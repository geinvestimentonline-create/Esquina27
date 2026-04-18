import { Router } from "express";
import { db, leadsTable } from "@workspace/db";
import { eq, desc } from "drizzle-orm";
import { requireAuth } from "../middlewares/auth";

const router = Router();

router.get("/leads", requireAuth, async (req, res): Promise<void> => {
  const { status, categoria } = req.query;

  const rows = await db.select().from(leadsTable).orderBy(desc(leadsTable.criadoEm));
  let result = rows;

  if (status && typeof status === "string") {
    result = result.filter(r => r.status === status);
  }
  if (categoria && typeof categoria === "string") {
    result = result.filter(r => r.categoria === categoria);
  }

  res.json(result);
});

router.post("/leads", requireAuth, async (req, res): Promise<void> => {
  const { nome, categoria, endereco, telefone, website, temApp, placeId, status, notas, lat, lng, rating } = req.body;

  if (!nome || !categoria) {
    res.status(400).json({ error: "Nome e categoria são obrigatórios" });
    return;
  }

  const [lead] = await db.insert(leadsTable).values({
    nome,
    categoria,
    endereco: endereco ?? "",
    telefone: telefone ?? null,
    website: website ?? null,
    temApp: temApp ?? false,
    placeId: placeId ?? null,
    status: status ?? "a_contatar",
    notas: notas ?? null,
    lat: lat ?? null,
    lng: lng ?? null,
    rating: rating ?? null,
  }).onConflictDoNothing().returning();

  if (!lead) {
    const existing = await db.select().from(leadsTable).where(eq(leadsTable.placeId, placeId));
    res.json(existing[0]);
    return;
  }

  res.json(lead);
});

router.patch("/leads/:id", requireAuth, async (req, res): Promise<void> => {
  const id = parseInt(req.params.id);
  if (isNaN(id)) {
    res.status(400).json({ error: "ID inválido" });
    return;
  }

  const { status, notas, telefone } = req.body;
  const updates: Record<string, unknown> = {};

  if (status !== undefined) updates.status = status;
  if (notas !== undefined) updates.notas = notas;
  if (telefone !== undefined) updates.telefone = telefone;

  if (Object.keys(updates).length === 0) {
    res.status(400).json({ error: "Nenhum campo para atualizar" });
    return;
  }

  const [lead] = await db.update(leadsTable).set(updates).where(eq(leadsTable.id, id)).returning();
  if (!lead) {
    res.status(404).json({ error: "Lead não encontrado" });
    return;
  }

  res.json(lead);
});

router.delete("/leads/:id", requireAuth, async (req, res): Promise<void> => {
  const id = parseInt(req.params.id);
  if (isNaN(id)) {
    res.status(400).json({ error: "ID inválido" });
    return;
  }

  await db.delete(leadsTable).where(eq(leadsTable.id, id));
  res.json({ success: true });
});

export default router;
