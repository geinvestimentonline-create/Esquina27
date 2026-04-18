import { Router } from "express";
import { requireAuth } from "../middlewares/auth";

const router = Router();

function detectHasApp(website: string): boolean {
  try {
    const url = new URL(website);
    const host = url.hostname.toLowerCase();
    const socialOnly = [
      "facebook.com", "instagram.com", "twitter.com", "x.com",
      "wa.me", "whatsapp.com", "linktr.ee", "linktree.com",
    ];
    if (socialOnly.some(s => host.includes(s))) return false;
    const appIndicators = [
      "app.", "pedido.", "delivery.", "menu.", "cardapio.",
      "order.", "pedidos.", "ifood.", "rappi.", "uber",
    ];
    return appIndicators.some(a => host.includes(a) || website.toLowerCase().includes(a));
  } catch {
    return false;
  }
}

const PLACE_TYPES = [
  "hamburgueria",
  "pizzaria",
  "acai",
  "lanchonete",
  "pastelaria",
  "churros",
  "sorvete",
  "cafeteria",
  "restaurante",
];

const TYPE_MAP: Record<string, string> = {
  hamburgueria: "burger",
  pizzaria: "pizza",
  acai: "acai",
  lanchonete: "lanchonete",
  pastelaria: "pastelaria",
  churros: "churros",
  sorvete: "sorvete",
  cafeteria: "cafe",
  restaurante: "restaurant",
};

async function geocodeCep(cep: string): Promise<{ lat: number; lng: number } | null> {
  const apiKey = process.env.GOOGLE_PLACES_API_KEY;
  if (!apiKey) return null;

  const cleanCep = cep.replace(/\D/g, "");
  const url = `https://maps.googleapis.com/maps/api/geocode/json?address=${cleanCep},+Brazil&key=${apiKey}`;
  const res = await fetch(url);
  const data = await res.json() as {
    status: string;
    results: Array<{ geometry: { location: { lat: number; lng: number } } }>;
  };

  if (data.status !== "OK" || !data.results[0]) return null;
  return data.results[0].geometry.location;
}

async function searchNearby(lat: number, lng: number, keyword: string, apiKey: string) {
  const url = `https://maps.googleapis.com/maps/api/place/nearbysearch/json?location=${lat},${lng}&radius=5000&keyword=${encodeURIComponent(keyword)}&type=restaurant&key=${apiKey}`;
  const res = await fetch(url);
  const data = await res.json() as {
    status: string;
    results: Array<{
      place_id: string;
      name: string;
      vicinity: string;
      formatted_phone_number?: string;
      website?: string;
      geometry: { location: { lat: number; lng: number } };
      rating?: number;
      types: string[];
    }>;
  };

  if (data.status !== "OK" && data.status !== "ZERO_RESULTS") return [];
  return data.results;
}

async function getPlaceDetails(placeId: string, apiKey: string) {
  const url = `https://maps.googleapis.com/maps/api/place/details/json?place_id=${placeId}&fields=name,formatted_phone_number,website,url&key=${apiKey}`;
  const res = await fetch(url);
  const data = await res.json() as {
    status: string;
    result?: {
      name?: string;
      formatted_phone_number?: string;
      website?: string;
      url?: string;
    };
  };

  if (data.status !== "OK") return null;
  return data.result;
}

router.get("/prospeccao/search", requireAuth, async (req, res): Promise<void> => {
  const apiKey = process.env.GOOGLE_PLACES_API_KEY;

  if (!apiKey) {
    res.status(503).json({
      error: "Google Places API não configurada. Adicione a variável GOOGLE_PLACES_API_KEY.",
      missingKey: true,
    });
    return;
  }

  const { cep, categoria } = req.query;
  const cepStr = (cep as string) || "04689-100";
  const categoriaStr = (categoria as string) || "";

  const coords = await geocodeCep(cepStr);
  if (!coords) {
    res.status(400).json({ error: "CEP não encontrado. Verifique o CEP informado." });
    return;
  }

  const { lat, lng } = coords;
  const keywords = categoriaStr ? [categoriaStr] : PLACE_TYPES;

  const seen = new Set<string>();
  const results: Array<{
    placeId: string;
    nome: string;
    categoria: string;
    endereco: string;
    telefone: string | null;
    website: string | null;
    temApp: boolean;
    lat: string;
    lng: string;
    rating: string | null;
  }> = [];

  for (const keyword of keywords) {
    const places = await searchNearby(lat, lng, keyword, apiKey);

    for (const place of places.slice(0, 20)) {
      if (seen.has(place.place_id)) continue;
      seen.add(place.place_id);

      let telefone: string | null = null;
      let website: string | null = null;

      const details = await getPlaceDetails(place.place_id, apiKey);
      if (details) {
        telefone = details.formatted_phone_number ?? null;
        website = details.website ?? null;
      }

      const hasWebsite = !!website;
      const hasApp = website ? detectHasApp(website) : false;

      results.push({
        placeId: place.place_id,
        nome: place.name,
        categoria: keyword,
        endereco: place.vicinity,
        telefone,
        website,
        temApp: hasApp,
        lat: String(place.geometry.location.lat),
        lng: String(place.geometry.location.lng),
        rating: place.rating != null ? String(place.rating) : null,
      });
    }
  }

  res.json({
    center: { lat, lng },
    cep: cepStr,
    total: results.length,
    results,
  });
});

router.get("/prospeccao/tipos", requireAuth, async (_req, res): Promise<void> => {
  res.json(PLACE_TYPES);
});

export default router;
