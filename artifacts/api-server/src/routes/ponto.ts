import { Router } from "express";
import { createHmac } from "crypto";
import { db, companyConfigTable, timeRecordsTable, usersTable } from "@workspace/db";
import { eq, and, desc, gte, sql } from "drizzle-orm";
import { requireAuth } from "../middlewares/auth";
import { logger } from "../lib/logger";

const router = Router();

// ─── TOTP helpers ─────────────────────────────────────────────────────────────
const WINDOW_SECS = 30;

function generateToken(secret: string, ts: number = Date.now()): string {
  const window = Math.floor(ts / (WINDOW_SECS * 1000));
  return createHmac("sha256", secret)
    .update(String(window))
    .digest("hex")
    .slice(0, 8)
    .toUpperCase();
}

function validateToken(secret: string, token: string): boolean {
  const now = Date.now();
  for (let offset = -1; offset <= 1; offset++) {
    const ts = now + offset * WINDOW_SECS * 1000;
    if (generateToken(secret, ts) === token.toUpperCase()) return true;
  }
  return false;
}

// ─── Haversine distance (meters) ─────────────────────────────────────────────
function distanceMeters(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371000;
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLng = (lng2 - lng1) * Math.PI / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
    Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

// ─── Get or seed company config ───────────────────────────────────────────────
async function getConfig() {
  const [cfg] = await db.select().from(companyConfigTable).limit(1);
  return cfg;
}

// ─── GET /api/ponto/config — company location config (master) ─────────────────
router.get("/ponto/config", requireAuth, async (req, res): Promise<void> => {
  const cfg = await getConfig();
  if (!cfg) { res.status(500).json({ error: "Configuração não encontrada" }); return; }
  res.json({
    lat: cfg.lat,
    lng: cfg.lng,
    radiusMeters: cfg.radiusMeters,
    updatedAt: cfg.updatedAt.toISOString(),
  });
});

// ─── PUT /api/ponto/config — update location (master) ────────────────────────
router.put("/ponto/config", requireAuth, async (req, res): Promise<void> => {
  const userId = req.session!.userId!;
  const [me] = await db.select().from(usersTable).where(eq(usersTable.id, userId));
  if (me?.role !== "master") { res.status(403).json({ error: "Sem permissão" }); return; }

  const { lat, lng, radiusMeters } = req.body;
  const cfg = await getConfig();
  if (!cfg) { res.status(500).json({ error: "Configuração não encontrada" }); return; }

  await db.update(companyConfigTable).set({
    lat: lat ?? null,
    lng: lng ?? null,
    radiusMeters: radiusMeters ?? 200,
    updatedAt: new Date(),
  }).where(eq(companyConfigTable.id, cfg.id));

  logger.info({ userId, lat, lng }, "Company location updated");
  res.json({ ok: true });
});

// ─── GET /api/ponto/qr — current rotating QR token (any authenticated user) ───
router.get("/ponto/qr", requireAuth, async (req, res): Promise<void> => {
  const cfg = await getConfig();
  if (!cfg) { res.status(500).json({ error: "Configuração não encontrada" }); return; }

  const now = Date.now();
  const token = generateToken(cfg.totpSecret, now);
  const windowMs = WINDOW_SECS * 1000;
  const expiresInMs = windowMs - (now % windowMs);

  res.json({
    token,
    qrData: `GALPAO27:${token}`,
    expiresInMs,
    hasLocation: !!(cfg.lat && cfg.lng),
    radiusMeters: cfg.radiusMeters,
  });
});

// ─── POST /api/ponto/geofence — clock in/out via GPS only (no QR needed) ──────
router.post("/ponto/geofence", requireAuth, async (req, res): Promise<void> => {
  const userId = req.session!.userId!;
  const { type, lat, lng } = req.body;

  if (!type || !["entrada", "saida", "intervalo_inicio", "intervalo_fim"].includes(type)) {
    res.status(400).json({ error: "Tipo inválido" });
    return;
  }

  if (!lat || !lng) {
    res.status(400).json({ error: "Localização necessária para usar o ponto por GPS" });
    return;
  }

  const cfg = await getConfig();
  if (!cfg) { res.status(500).json({ error: "Configuração não encontrada" }); return; }

  if (!cfg.lat || !cfg.lng) {
    res.status(400).json({
      error: "A localização da empresa ainda não foi configurada. Peça para o responsável configurar na aba QR code.",
    });
    return;
  }

  const dist = distanceMeters(lat, lng, cfg.lat, cfg.lng);
  if (dist > cfg.radiusMeters) {
    res.status(403).json({
      error: `Você está a ${Math.round(dist)}m da empresa. É necessário estar dentro de ${cfg.radiusMeters}m para registrar o ponto por GPS.`,
      distance: Math.round(dist),
      radiusMeters: cfg.radiusMeters,
    });
    return;
  }

  // Prevent duplicate clock for same type in last 5 minutes
  const fiveMinAgo = new Date(Date.now() - 5 * 60 * 1000);
  const recent = await db
    .select()
    .from(timeRecordsTable)
    .where(and(eq(timeRecordsTable.userId, userId), eq(timeRecordsTable.type, type), gte(timeRecordsTable.recordedAt, fiveMinAgo)))
    .limit(1);

  if (recent.length > 0) {
    res.status(409).json({ error: "Ponto já registrado nos últimos 5 minutos" });
    return;
  }

  const [record] = await db.insert(timeRecordsTable).values({
    userId,
    sessionId: null,
    type,
    lat,
    lng,
    status: "ok",
  }).returning();

  const messages: Record<string, string> = {
    entrada: "Entrada registrada pelo GPS!",
    saida: "Saída registrada pelo GPS!",
    intervalo_inicio: "Início de intervalo registrado pelo GPS!",
    intervalo_fim: "Retorno de intervalo registrado pelo GPS!",
  };

  res.json({
    ok: true,
    status: "ok",
    message: messages[type] ?? "Ponto registrado!",
    recordId: record.id,
    recordedAt: record.recordedAt.toISOString(),
    distance: Math.round(dist),
  });
});

// ─── POST /api/ponto/clock — employee clocks in/out ──────────────────────────
router.post("/ponto/clock", requireAuth, async (req, res): Promise<void> => {
  const userId = req.session!.userId!;
  const { token, type, lat, lng } = req.body;

  if (!token || !type || !["entrada", "saida", "intervalo_inicio", "intervalo_fim"].includes(type)) {
    res.status(400).json({ error: "Dados inválidos" });
    return;
  }

  const cfg = await getConfig();
  if (!cfg) { res.status(500).json({ error: "Configuração não encontrada" }); return; }

  // Validate TOTP token
  if (!validateToken(cfg.totpSecret, token)) {
    res.status(400).json({ error: "QR code inválido ou expirado. Solicite um novo código." });
    return;
  }

  // Location check (only if company has configured coordinates)
  let status: "ok" | "fora_do_local" | "sem_localizacao" = "ok";
  if (cfg.lat && cfg.lng) {
    if (!lat || !lng) {
      status = "sem_localizacao";
    } else {
      const dist = distanceMeters(lat, lng, cfg.lat, cfg.lng);
      if (dist > cfg.radiusMeters) {
        status = "fora_do_local";
      }
    }
  }

  // Prevent duplicate clock for same type in last 5 minutes
  const fiveMinAgo = new Date(Date.now() - 5 * 60 * 1000);
  const recent = await db
    .select()
    .from(timeRecordsTable)
    .where(and(eq(timeRecordsTable.userId, userId), eq(timeRecordsTable.type, type), gte(timeRecordsTable.recordedAt, fiveMinAgo)))
    .limit(1);

  if (recent.length > 0) {
    res.status(409).json({ error: "Ponto já registrado nos últimos 5 minutos" });
    return;
  }

  const [record] = await db.insert(timeRecordsTable).values({
    userId,
    sessionId: null,
    type,
    lat: lat ?? null,
    lng: lng ?? null,
    status,
  }).returning();

  const messages: Record<string, string> = {
    entrada: "Entrada registrada!",
    saida: "Saída registrada!",
    intervalo_inicio: "Início de intervalo registrado!",
    intervalo_fim: "Retorno de intervalo registrado!",
  };

  res.json({
    ok: true,
    status,
    message: messages[type] ?? "Ponto registrado!",
    recordId: record.id,
    recordedAt: record.recordedAt.toISOString(),
    locationWarning: status === "fora_do_local"
      ? `Você está fora do raio da empresa (${cfg.radiusMeters}m)`
      : null,
  });
});

// ─── GET /api/ponto/my-records — my records ───────────────────────────────────
router.get("/ponto/my-records", requireAuth, async (req, res): Promise<void> => {
  const userId = req.session!.userId!;
  const days = parseInt(req.query.days as string) || 7;
  const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);

  const records = await db
    .select()
    .from(timeRecordsTable)
    .where(and(eq(timeRecordsTable.userId, userId), gte(timeRecordsTable.recordedAt, since)))
    .orderBy(desc(timeRecordsTable.recordedAt));

  res.json(records.map(r => ({
    id: r.id,
    type: r.type,
    recordedAt: r.recordedAt.toISOString(),
    status: r.status,
    notes: r.notes,
  })));
});

// ─── GET /api/ponto/admin — admin view ───────────────────────────────────────
router.get("/ponto/admin", requireAuth, async (req, res): Promise<void> => {
  const userId = req.session!.userId!;
  const [me] = await db.select().from(usersTable).where(eq(usersTable.id, userId));
  if (me?.role !== "master") { res.status(403).json({ error: "Sem permissão" }); return; }

  const today = req.query.date as string || new Date().toISOString().slice(0, 10);

  const rows = await db.execute(sql.raw(`
    SELECT
      tr.id, tr.type, tr.recorded_at, tr.status, tr.notes, tr.lat, tr.lng,
      u.name AS user_name, u.id AS user_id
    FROM time_records tr
    JOIN users u ON u.id = tr.user_id
    WHERE DATE(tr.recorded_at AT TIME ZONE 'America/Sao_Paulo') = '${today}'
    ORDER BY tr.recorded_at ASC
  `));

  res.json((rows.rows as Array<{
    id: number; type: string; recorded_at: string; status: string;
    notes: string | null; lat: number | null; lng: number | null;
    user_name: string; user_id: number;
  }>).map(r => ({
    id: r.id,
    type: r.type,
    recordedAt: r.recorded_at,
    status: r.status,
    notes: r.notes,
    userName: r.user_name,
    userId: r.user_id,
  })));
});

// ─── Geocode address via Nominatim (proxied to add User-Agent) ────────────────
// Accepts: ?street=...&city=...&state=...  OR  ?q=... (free text fallback)
router.get("/ponto/geocode", requireAuth, async (req, res) => {
  const { q, street, city, state } = req.query as { q?: string; street?: string; city?: string; state?: string };

  let url: string;
  if (street && city) {
    const params = new URLSearchParams({
      street: street,
      city: city,
      ...(state ? { state } : {}),
      country: "Brazil",
      format: "json",
      limit: "1",
      countrycodes: "br",
    });
    url = `https://nominatim.openstreetmap.org/search?${params}`;
  } else if (q) {
    url = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(q)}&format=json&limit=1&countrycodes=br`;
  } else {
    return res.status(400).json({ error: "Informe street+city ou q" });
  }

  const response = await fetch(url, {
    headers: {
      "User-Agent": "Galpao27App/1.0 (contact@galpao27.com.br)",
      "Accept-Language": "pt-BR",
    },
  });

  if (!response.ok) return res.status(502).json({ error: "Erro ao consultar geocodificação" });

  const results = await response.json() as Array<{ lat: string; lon: string; display_name: string }>;
  return res.json(results);
});

export default router;
