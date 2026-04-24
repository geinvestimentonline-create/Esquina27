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

// ─── GET /api/ponto/all-users — list all users (master) ──────────────────────
router.get("/ponto/all-users", requireAuth, async (req, res): Promise<void> => {
  const userId = req.session!.userId!;
  const [me] = await db.select().from(usersTable).where(eq(usersTable.id, userId));
  if (me?.role !== "master") { res.status(403).json({ error: "Sem permissão" }); return; }
  const users = await db.select({ id: usersTable.id, name: usersTable.name }).from(usersTable).orderBy(usersTable.name);
  res.json(users);
});

// ─── DELETE /api/ponto/records/:id — master delete a record ──────────────────
router.delete("/ponto/records/:id", requireAuth, async (req, res): Promise<void> => {
  const userId = req.session!.userId!;
  const [me] = await db.select().from(usersTable).where(eq(usersTable.id, userId));
  if (me?.role !== "master") { res.status(403).json({ error: "Sem permissão" }); return; }

  const id = parseInt(req.params.id);
  if (isNaN(id)) { res.status(400).json({ error: "ID inválido" }); return; }

  await db.delete(timeRecordsTable).where(eq(timeRecordsTable.id, id));
  logger.info({ userId, recordId: id }, "Ponto record deleted by master");
  res.json({ ok: true });
});

// ─── PATCH /api/ponto/records/:id — master edit a record ─────────────────────
router.patch("/ponto/records/:id", requireAuth, async (req, res): Promise<void> => {
  const userId = req.session!.userId!;
  const [me] = await db.select().from(usersTable).where(eq(usersTable.id, userId));
  if (me?.role !== "master") { res.status(403).json({ error: "Sem permissão" }); return; }

  const id = parseInt(req.params.id);
  if (isNaN(id)) { res.status(400).json({ error: "ID inválido" }); return; }

  const { type, recordedAt, notes } = req.body;
  const validTypes = ["entrada", "saida", "intervalo_inicio", "intervalo_fim"];
  if (type && !validTypes.includes(type)) { res.status(400).json({ error: "Tipo inválido" }); return; }

  const update: Record<string, unknown> = {};
  if (type) update.type = type;
  if (recordedAt) update.recordedAt = new Date(recordedAt);
  if (notes !== undefined) update.notes = notes;

  if (Object.keys(update).length === 0) { res.status(400).json({ error: "Nenhum campo para atualizar" }); return; }

  const [updated] = await db.update(timeRecordsTable).set(update).where(eq(timeRecordsTable.id, id)).returning();
  logger.info({ userId, recordId: id, update }, "Ponto record edited by master");
  res.json({ ok: true, record: updated });
});

// ─── GET /api/ponto/report — hours report per user for a date range ───────────
router.get("/ponto/report", requireAuth, async (req, res): Promise<void> => {
  const userId = req.session!.userId!;
  const [me] = await db.select().from(usersTable).where(eq(usersTable.id, userId));
  if (me?.role !== "master") { res.status(403).json({ error: "Sem permissão" }); return; }

  const { startDate, endDate } = req.query as { startDate?: string; endDate?: string };
  const start = startDate || new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const end = endDate || new Date().toISOString().slice(0, 10);

  const rows = await db.execute(sql.raw(`
    SELECT
      tr.id, tr.type, tr.recorded_at, tr.status,
      u.name AS user_name, u.id AS user_id
    FROM time_records tr
    JOIN users u ON u.id = tr.user_id
    WHERE DATE(tr.recorded_at AT TIME ZONE 'America/Sao_Paulo') BETWEEN '${start}' AND '${end}'
    ORDER BY u.name ASC, tr.recorded_at ASC
  `));

  type Row = { id: number; type: string; recorded_at: string; status: string; user_name: string; user_id: number };
  const allRows = rows.rows as Row[];

  // Group by user → date → records
  const byUserDate: Record<string, Record<string, Row[]>> = {};
  for (const r of allRows) {
    const dateStr = new Date(r.recorded_at).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" });
    const key = String(r.user_id);
    if (!byUserDate[key]) byUserDate[key] = {};
    if (!byUserDate[key][dateStr]) byUserDate[key][dateStr] = [];
    byUserDate[key][dateStr].push(r);
  }

  function calcDay(dayRecords: Row[]) {
    const entrada = dayRecords.find(r => r.type === "entrada");
    const saida = dayRecords.find(r => r.type === "saida");
    const intInicio = dayRecords.find(r => r.type === "intervalo_inicio");
    const intFim = dayRecords.find(r => r.type === "intervalo_fim");
    if (!entrada) return { workedMinutes: null, complete: false, overtime: false };
    if (!saida) return { workedMinutes: null, complete: false, overtime: false };
    const totalMs = new Date(saida.recorded_at).getTime() - new Date(entrada.recorded_at).getTime();
    let breakMs = 0;
    if (intInicio && intFim) {
      breakMs = Math.max(0, new Date(intFim.recorded_at).getTime() - new Date(intInicio.recorded_at).getTime());
    }
    const workedMinutes = Math.round((totalMs - breakMs) / 60000);
    const overtime = workedMinutes > 480;
    return { workedMinutes, complete: true, overtime };
  }

  const result = Object.entries(byUserDate).map(([uid, dateMap]) => {
    const name = allRows.find(r => String(r.user_id) === uid)?.user_name ?? "";
    const days = Object.entries(dateMap).map(([date, dayRecs]) => {
      const { workedMinutes, complete, overtime } = calcDay(dayRecs);
      return { date, records: dayRecs.length, workedMinutes, complete, overtime };
    });
    const totalMinutes = days.reduce((s, d) => s + (d.workedMinutes ?? 0), 0);
    return { userId: Number(uid), name, days, totalMinutes };
  });

  res.json(result);
});

// ─── GET /api/ponto/export — CSV export for a date range ─────────────────────
router.get("/ponto/export", requireAuth, async (req, res): Promise<void> => {
  const userId = req.session!.userId!;
  const [me] = await db.select().from(usersTable).where(eq(usersTable.id, userId));
  if (me?.role !== "master") { res.status(403).json({ error: "Sem permissão" }); return; }

  const { startDate, endDate } = req.query as { startDate?: string; endDate?: string };
  const start = startDate || new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const end = endDate || new Date().toISOString().slice(0, 10);

  const rows = await db.execute(sql.raw(`
    SELECT
      tr.type, tr.recorded_at,
      u.name AS user_name, u.id AS user_id
    FROM time_records tr
    JOIN users u ON u.id = tr.user_id
    WHERE DATE(tr.recorded_at AT TIME ZONE 'America/Sao_Paulo') BETWEEN '${start}' AND '${end}'
    ORDER BY u.name ASC, tr.recorded_at ASC
  `));

  type Row = { type: string; recorded_at: string; user_name: string; user_id: number };
  const allRows = rows.rows as Row[];

  // Group by user → date
  const byUserDate: Record<string, Record<string, Row[]>> = {};
  for (const r of allRows) {
    const dateStr = new Date(r.recorded_at).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" });
    const key = `${r.user_id}|${r.user_name}`;
    if (!byUserDate[key]) byUserDate[key] = {};
    if (!byUserDate[key][dateStr]) byUserDate[key][dateStr] = [];
    byUserDate[key][dateStr].push(r);
  }

  function fmtTime(r: Row | undefined) {
    if (!r) return "";
    return new Date(r.recorded_at).toLocaleTimeString("pt-BR", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit" });
  }

  const lines: string[] = ["Nome,Data,Entrada,Saída Almoço,Retorno Almoço,Saída,Total Horas,Status"];
  for (const [key, dateMap] of Object.entries(byUserDate)) {
    const name = key.split("|")[1];
    for (const [date, dayRecs] of Object.entries(dateMap)) {
      const entrada = dayRecs.find(r => r.type === "entrada");
      const saida = dayRecs.find(r => r.type === "saida");
      const intInicio = dayRecs.find(r => r.type === "intervalo_inicio");
      const intFim = dayRecs.find(r => r.type === "intervalo_fim");
      let totalHoras = "";
      let status = "Incompleto";
      if (entrada && saida) {
        const totalMs = new Date(saida.recorded_at).getTime() - new Date(entrada.recorded_at).getTime();
        let breakMs = 0;
        if (intInicio && intFim) breakMs = Math.max(0, new Date(intFim.recorded_at).getTime() - new Date(intInicio.recorded_at).getTime());
        const mins = Math.round((totalMs - breakMs) / 60000);
        totalHoras = `${Math.floor(mins / 60)}h${String(mins % 60).padStart(2, "0")}`;
        status = mins > 480 ? "Hora Extra" : "Completo";
      }
      lines.push(`"${name}","${date}","${fmtTime(entrada)}","${fmtTime(intInicio)}","${fmtTime(intFim)}","${fmtTime(saida)}","${totalHoras}","${status}"`);
    }
  }

  const csv = lines.join("\n");
  res.setHeader("Content-Type", "text/csv; charset=utf-8");
  res.setHeader("Content-Disposition", `attachment; filename="ponto_${start}_${end}.csv"`);
  res.send("\uFEFF" + csv);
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
