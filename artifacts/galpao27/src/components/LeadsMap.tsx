import { useEffect, useRef } from "react";
import type { Map as LeafletMap } from "leaflet";

interface LeadPin {
  id: number;
  nome: string;
  categoria: string;
  endereco: string;
  lat: string | null;
  lng: string | null;
  status: string;
  website: string | null;
}

interface LeadsMapProps {
  center: { lat: number; lng: number };
  leads: LeadPin[];
  onSelectLead?: (id: number) => void;
}

const STATUS_COLORS: Record<string, string> = {
  a_contatar: "#3b82f6",
  contatado: "#f59e0b",
  fechado: "#22c55e",
  descartado: "#ef4444",
};

export default function LeadsMap({ center, leads, onSelectLead }: LeadsMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<LeafletMap | null>(null);

  useEffect(() => {
    if (!containerRef.current) return;

    let L: typeof import("leaflet");

    async function initMap() {
      L = (await import("leaflet")).default;
      await import("leaflet/dist/leaflet.css");

      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
      }

      const map = L.map(containerRef.current!, {
        center: [center.lat, center.lng],
        zoom: 14,
        zoomControl: true,
      });

      mapRef.current = map;

      L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
        maxZoom: 19,
      }).addTo(map);

      const centerIcon = L.divIcon({
        html: `<div style="
          width: 20px; height: 20px; background: #7c3aed;
          border: 3px solid white; border-radius: 50%;
          box-shadow: 0 2px 8px rgba(0,0,0,0.4);
        "></div>`,
        className: "",
        iconSize: [20, 20],
        iconAnchor: [10, 10],
      });

      L.marker([center.lat, center.lng], { icon: centerIcon })
        .addTo(map)
        .bindPopup("<b>📍 CEP de referência</b><br>Raio de 5km");

      leads.forEach(lead => {
        if (!lead.lat || !lead.lng) return;
        const lat = parseFloat(lead.lat);
        const lng = parseFloat(lead.lng);
        if (isNaN(lat) || isNaN(lng)) return;

        const color = STATUS_COLORS[lead.status] ?? "#3b82f6";
        const hasApp = !!lead.website || lead.temApp;

        const icon = L.divIcon({
          html: `<div style="
            width: 14px; height: 14px; background: ${color};
            border: 2px solid white; border-radius: 50%;
            box-shadow: 0 1px 4px rgba(0,0,0,0.4);
            cursor: pointer;
          "></div>`,
          className: "",
          iconSize: [14, 14],
          iconAnchor: [7, 7],
        });

        const marker = L.marker([lat, lng], { icon }).addTo(map);
        const popupContent = `
          <div style="min-width: 160px;">
            <b style="font-size: 13px;">${lead.nome}</b><br>
            <span style="color: #6b7280; font-size: 11px;">${lead.categoria}</span><br>
            <span style="font-size: 11px;">${lead.endereco}</span><br>
            ${hasApp
              ? `<span style="color: #f59e0b; font-size: 11px;">⚠️ Tem site</span>`
              : `<span style="color: #22c55e; font-size: 11px;">✅ Sem site — oportunidade!</span>`
            }
          </div>
        `;
        marker.bindPopup(popupContent);
        marker.on("click", () => {
          onSelectLead?.(lead.id);
        });
      });

      const validLeads = leads.filter(l => l.lat && l.lng);
      if (validLeads.length > 0) {
        const bounds = L.latLngBounds([
          [center.lat, center.lng],
          ...validLeads.map(l => [parseFloat(l.lat!), parseFloat(l.lng!)] as [number, number]),
        ]);
        map.fitBounds(bounds, { padding: [30, 30], maxZoom: 15 });
      }
    }

    initMap();

    return () => {
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
      }
    };
  }, [center.lat, center.lng, leads, onSelectLead]);

  return (
    <div
      ref={containerRef}
      style={{ height: "360px", width: "100%", borderRadius: "0.75rem", overflow: "hidden" }}
    />
  );
}
