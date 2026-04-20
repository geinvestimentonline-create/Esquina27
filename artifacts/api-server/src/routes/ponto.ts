import { Router } from "express";
import { createHmac, randomBytes } from "crypto";
import { db, companySessionsTable, timeRecordsTable, usersTable } from "@workspace/db";
import { eq, and, desc, gte, lte, sql } from "drizzle-orm";
import { requireAuth } from "../middlewares/auth";
import { logger } from "../lib/logger";

const router = Router();

// ─── TOTP helpers ────────────────────────────────────────────────────────────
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
  // Accept current window ±1 (90s grace for clock drift + scan time)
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

function todayStr(): string {
  return new Date().toISOString().slice(0, 10);
}

// ─── GET /api/ponto/session — today's session status ─────────────────────────
router.get("/ponto/session", requireAuth, async (req, res): Promise<void> => {
  const today = todayStr();
  const [session] = await db
    .select()
    .from(companySessionsTable)
    .where(eq(companySessionsTable.date, today))
    .orderBy(desc(companySessionsTable.openedAt))
    .limit(1);

  if (!session) {
    res.json({ open: false });
    return;
  }

  const opener = await db
    .select({ name: usersTable.name })
    .from(usersTable)
    .where(eq(usersTable.id, session.openedBy));

  res.json({
    open: !session.closedAt,
    sessionId: session.id,
    openedAt: session.openedAt.toISOString(),
    openedBy: opener[0]?.name ?? "",
    lat: session.lat,
    lng: session.lng,
    radiusMeters: session.radiusMeters,
  });
});

// ─── GET /api/ponto/qr — current token + expiry (master only) ─────────────────
router.get("/ponto/qr", requireAuth, async (req, res): Promise<void> => {
  const userId = req.session!.userId!;
  const [me] = await db.select().from(usersTable).where(eq(usersTable.id, userId));
  if (me?.role !== "master") {
    res.status(403).json({ error: "Apenas administradores podem ver o QR" });
    return;
  }

  const today = todayStr();
  const [session] = await db
    .select()
    .from(companySessionsTable)
    .where(and(eq(companySessionsTable.date, today), sql`closed_at IS NULL`))
    .orderBy(desc(companySessionsTable.openedAt))
    .limit(1);

  if (!session) {
    res.status(404).json({ error: "Empresa ainda não foi aberta hoje" });
    return;
  }

  const now = Date.now();
  const token = generateToken(session.totpSecret, now);
  const windowMs = WINDOW_SECS * 1000;
  const expiresInMs = windowMs - (now % windowMs);

  res.json({
    token,
    qrData: `GALPAO27:${token}`,
    expiresInMs,
    sessionId: session.id,
    openedAt: session.openedAt.toISOString(),
  });
});

// ─── POST /api/ponto/open — responsável abre a empresa ───────────────────────
router.post("/ponto/open", requireAuth, async (req, res): Promise<void> => {
  const userId = req.session!.userId!;
  const [me] = await db.select().from(usersTable).where(eq(usersTable.id, userId));
  if (me?.role !== "master") {
    res.status(403).json({ error: "Apenas administradores podem abrir a empresa" });
    return;
  }

  const today = todayStr();
  const existing = await db
    .select()
    .from(companySessionsTable)
    .where(and(eq(companySessionsTable.date, today), sql`closed_at IS NULL`))
    .limit(1);

  if (existing.length > 0) {
    res.status(409).json({ error: "Empresa já está aberta hoje" });
    return;
  }

  const { lat, lng, radiusMeters } = req.body;
  const secret = randomBytes(32).toString("hex");

  const [session] = await db.insert(companySessionsTable).values({
    date: today,
    openedBy: userId,
    totpSecret: secret,
    lat: lat ?? null,
    lng: lng ?? null,
    radiusMeters: radiusMeters ?? 200,
  }).returning();

  // Approve any time records that were waiting for today's opening
  await db.execute(sql.raw(`
    UPDATE time_records
    SET status = 'ok', session_id = ${session.id}
    WHERE status = 'sem_abertura'
      AND DATE(recorded_at AT TIME ZONE 'America/Sao_Paulo') = '${today}'
  `));

  logger.info({ sessionId: session.id, userId }, "Company opened for the day");
  res.status(201).json({ sessionId: session.id, openedAt: session.openedAt.toISOString() });
});

// ─── POST /api/ponto/close — responsável fecha a empresa ─────────────────────
router.post("/ponto/close", requireAuth, async (req, res): Promise<void> => {
  const userId = req.session!.userId!;
  const [me] = await db.select().from(usersTable).where(eq(usersTable.id, userId));
  if (me?.role !== "master") {
    res.status(403).json({ error: "Apenas administradores podem fechar a empresa" });
    return;
  }

  const today = todayStr();
  const [session] = await db
    .select()
    .from(companySessionsTable)
    .where(and(eq(companySessionsTable.date, today), sql`closed_at IS NULL`))
    .orderBy(desc(companySessionsTable.openedAt))
    .limit(1);

  if (!session) {
    res.status(404).json({ error: "Nenhuma sessão aberta encontrada" });
    return;
  }

  await db
    .update(companySessionsTable)
    .set({ closedAt: new Date() })
    .where(eq(companySessionsTable.id, session.id));

  res.json({ ok: true });
});

// ─── POST /api/ponto/clock — funcionário bate o ponto ────────────────────────
router.post("/ponto/clock", requireAuth, async (req, res): Promise<void> => {
  const userId = req.session!.userId!;
  const { token, type, lat, lng } = req.body;

  if (!token || !type || !["entrada", "saida", "intervalo_inicio", "intervalo_fim"].includes(type)) {
    res.status(400).json({ error: "Dados inválidos" });
    return;
  }

  const today = todayStr();

  // Find open session for today
  const [session] = await db
    .select()
    .from(companySessionsTable)
    .where(and(eq(companySessionsTable.date, today), sql`closed_at IS NULL`))
    .orderBy(desc(companySessionsTable.openedAt))
    .limit(1);

  // If no session open — save record as sem_abertura
  if (!session) {
    const [record] = await db.insert(timeRecordsTable).values({
      userId,
      sessionId: null,
      type,
      lat: lat ?? null,
      lng: lng ?? null,
      status: "sem_abertura",
      notes: "Empresa não estava aberta no momento",
    }).returning();
    res.json({
      ok: true,
      status: "sem_abertura",
      message: "Ponto registrado — aguardando abertura do responsável (não contará como atraso)",
      recordId: record.id,
      recordedAt: record.recordedAt.toISOString(),
    });
    return;
  }

  // Validate TOTP token
  if (!validateToken(session.totpSecret, token)) {
    res.status(400).json({ error: "QR code inválido ou expirado. Peça para mostrar o QR novamente." });
    return;
  }

  // Check location if session has coordinates
  let status: "ok" | "fora_do_local" | "sem_localizacao" = "ok";
  if (session.lat && session.lng) {
    if (!lat || !lng) {
      status = "sem_localizacao";
    } else {
      const dist = distanceMeters(lat, lng, session.lat, session.lng);
      if (dist > session.radiusMeters) {
        status = "fora_do_local";
      }
    }
  }

  // Prevent duplicate clock for same type in last 5 minutes
  const fiveMinAgo = new Date(Date.now() - 5 * 60 * 1000);
  const recent = await db
    .select()
    .from(timeRecordsTable)
    .where(
      and(
        eq(timeRecordsTable.userId, userId),
        eq(timeRecordsTable.type, type),
        gte(timeRecordsTable.recordedAt, fiveMinAgo)
      )
    )
    .limit(1);

  if (recent.length > 0) {
    res.status(409).json({ error: "Ponto já registrado nos últimos 5 minutos" });
    return;
  }

  const [record] = await db.insert(timeRecordsTable).values({
    userId,
    sessionId: session.id,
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
    locationWarning: status === "fora_do_local" ? "Você está fora do raio da empresa" : null,
  });
});

// ─── GET /api/ponto/my-records — meus registros ───────────────────────────────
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

// ─── GET /api/ponto/admin — visão admin ──────────────────────────────────────
router.get("/ponto/admin", requireAuth, async (req, res): Promise<void> => {
  const userId = req.session!.userId!;
  const [me] = await db.select().from(usersTable).where(eq(usersTable.id, userId));
  if (me?.role !== "master") {
    res.status(403).json({ error: "Sem permissão" });
    return;
  }

  const today = req.query.date as string || todayStr();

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

export default router;
