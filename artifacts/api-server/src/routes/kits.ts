import { Router } from "express";
import { requireAuth } from "../middlewares/auth";
import { db, productVariationsTable, productsTable, stockMovementsTable, activityLogsTable } from "@workspace/db";
import { kitsTable, kitItemsTable } from "@workspace/db/schema";
import { eq, inArray } from "drizzle-orm";
import { broadcast } from "../lib/sse";

const router = Router();

// List all kits with their items
router.get("/kits", requireAuth, async (_req, res): Promise<void> => {
  const kits = await db.select().from(kitsTable).orderBy(kitsTable.createdAt);

  const result = await Promise.all(kits.map(async (kit) => {
    const items = await db
      .select({
        id: kitItemsTable.id,
        quantity: kitItemsTable.quantity,
        variationId: kitItemsTable.variationId,
        sku: productVariationsTable.sku,
        size: productVariationsTable.size,
        stockQty: productVariationsTable.quantity,
        productName: productsTable.name,
        productColor: productsTable.color,
      })
      .from(kitItemsTable)
      .innerJoin(productVariationsTable, eq(kitItemsTable.variationId, productVariationsTable.id))
      .innerJoin(productsTable, eq(productVariationsTable.productId, productsTable.id))
      .where(eq(kitItemsTable.kitId, kit.id));

    return { ...kit, items };
  }));

  res.json(result);
});

// Create a kit
router.post("/kits", requireAuth, async (req, res): Promise<void> => {
  const { name, kitSku, items } = req.body as {
    name?: string;
    kitSku?: string;
    items?: { variationId: number; quantity: number }[];
  };

  if (!name || typeof name !== "string" || !name.trim()) {
    res.status(400).json({ error: "Nome do kit obrigatório" });
    return;
  }
  if (!kitSku || typeof kitSku !== "string" || !kitSku.trim()) {
    res.status(400).json({ error: "SKU do kit obrigatório" });
    return;
  }
  if (!Array.isArray(items) || items.length === 0) {
    res.status(400).json({ error: "Kit deve ter pelo menos um componente" });
    return;
  }

  const { photoUrl } = req.body as { photoUrl?: string };

  const skuUpper = kitSku.toUpperCase().trim();

  const existing = await db.select().from(kitsTable).where(eq(kitsTable.kitSku, skuUpper));
  if (existing.length > 0) {
    res.status(409).json({ error: "SKU de kit já existe" });
    return;
  }

  const [kit] = await db.insert(kitsTable).values({ name: name.trim(), kitSku: skuUpper, photoUrl: photoUrl || null }).returning();

  await db.insert(kitItemsTable).values(
    items.map(i => ({ kitId: kit.id, variationId: Number(i.variationId), quantity: Number(i.quantity) || 1 }))
  );

  res.status(201).json(kit);
});

// Update kit photo
router.patch("/kits/:id/photo", requireAuth, async (req, res): Promise<void> => {
  const id = parseInt(req.params.id as string, 10);
  if (isNaN(id)) { res.status(400).json({ error: "ID inválido" }); return; }
  const { photoUrl } = req.body as { photoUrl?: string | null };
  await db.update(kitsTable).set({ photoUrl: photoUrl ?? null }).where(eq(kitsTable.id, id));
  res.json({ ok: true });
});

// Delete a kit
router.delete("/kits/:id", requireAuth, async (req, res): Promise<void> => {
  const id = parseInt(req.params.id as string, 10);
  if (isNaN(id)) { res.status(400).json({ error: "ID inválido" }); return; }
  await db.delete(kitsTable).where(eq(kitsTable.id, id));
  res.sendStatus(204);
});

// Give stock exit for a kit sale
router.post("/kits/exit", requireAuth, async (req, res): Promise<void> => {
  const { kitId, kitsQty, note } = req.body as { kitId?: number; kitsQty?: number; note?: string };

  if (!kitId || typeof kitId !== "number") {
    res.status(400).json({ error: "kitId obrigatório" });
    return;
  }
  const qty = Number(kitsQty) || 0;
  if (qty < 1) {
    res.status(400).json({ error: "kitsQty deve ser >= 1" });
    return;
  }

  const [kit] = await db.select().from(kitsTable).where(eq(kitsTable.id, kitId));
  if (!kit) { res.status(404).json({ error: "Kit não encontrado" }); return; }

  const items = await db.select().from(kitItemsTable).where(eq(kitItemsTable.kitId, kitId));
  if (items.length === 0) { res.status(400).json({ error: "Kit sem itens" }); return; }

  const variationIds = items.map(i => i.variationId);
  const variations = await db
    .select()
    .from(productVariationsTable)
    .where(inArray(productVariationsTable.id, variationIds));

  // Check stock for all items before deducting
  for (const item of items) {
    const v = variations.find(v => v.id === item.variationId);
    if (!v) { res.status(400).json({ error: `Variação ${item.variationId} não encontrada` }); return; }
    const needed = item.quantity * qty;
    if (v.quantity < needed) {
      res.status(400).json({ error: `Estoque insuficiente para SKU ${v.sku}: ${v.quantity} disponível, ${needed} necessário` });
      return;
    }
  }

  // Deduct stock and record movements
  const movements = [];
  const userId = (req as { user?: { id: number } }).user?.id ?? 0;

  for (const item of items) {
    const v = variations.find(v => v.id === item.variationId)!;
    const deduct = item.quantity * qty;
    const newQty = v.quantity - deduct;

    await db.update(productVariationsTable)
      .set({ quantity: newQty, updatedAt: new Date() })
      .where(eq(productVariationsTable.id, item.variationId));

    const movNote = `Kit ${kit.kitSku} (${qty}x)${note ? ` — ${note}` : ""}`;

    await db.insert(stockMovementsTable).values({
      variationId: item.variationId,
      type: "exit",
      quantity: deduct,
      note: movNote,
    });

    await db.insert(activityLogsTable).values({
      userId,
      action: "exit",
      variationId: item.variationId,
      quantity: deduct,
      note: movNote,
    });

    movements.push({ variationId: item.variationId, sku: v.sku, deducted: deduct, newQty });
  }

  broadcast("stock");
  res.json({ kit: kit.kitSku, kitsQty: qty, movements });
});

export default router;
