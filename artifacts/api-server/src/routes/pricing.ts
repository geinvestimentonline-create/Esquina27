import { Router } from "express";
import { db, productsTable, productVariationsTable } from "@workspace/db";
import { eq, desc } from "drizzle-orm";
import { requireAuth } from "../middlewares/auth";

const router = Router();

router.get("/pricing/products", requireAuth, async (_req, res): Promise<void> => {
  const all = await db
    .select({ product: productsTable, variation: productVariationsTable })
    .from(productVariationsTable)
    .leftJoin(productsTable, eq(productVariationsTable.productId, productsTable.id))
    .orderBy(productsTable.code, productsTable.color, productVariationsTable.size);

  const map = new Map<number, { id: number; code: string; name: string; color: string; imageUrl: string | null; variations: any[] }>();

  for (const r of all) {
    if (!r.product) continue;
    if (!map.has(r.product.id)) {
      map.set(r.product.id, {
        id: r.product.id,
        code: r.product.code,
        name: r.product.name,
        color: r.product.color,
        imageUrl: r.product.imageUrl ?? null,
        variations: [],
      });
    }
    map.get(r.product.id)!.variations.push({
      id: r.variation.id,
      sku: r.variation.sku,
      size: r.variation.size,
      quantity: r.variation.quantity,
      costPriceCents: r.variation.costPriceCents,
      salePriceCents: r.variation.salePriceCents,
    });
  }

  res.json(Array.from(map.values()));
});

router.patch("/pricing/variation/:id", requireAuth, async (req, res): Promise<void> => {
  if (req.session!.role !== "master") {
    res.status(403).json({ error: "Apenas master pode editar preços" });
    return;
  }
  const id = parseInt(req.params.id, 10);
  if (isNaN(id)) { res.status(400).json({ error: "ID inválido" }); return; }

  const { costPriceCents, salePriceCents } = req.body;
  const updates: Record<string, unknown> = {};
  if (costPriceCents !== undefined) updates.costPriceCents = parseInt(String(costPriceCents), 10);
  if (salePriceCents !== undefined) updates.salePriceCents = parseInt(String(salePriceCents), 10);

  const [v] = await db.update(productVariationsTable).set(updates).where(eq(productVariationsTable.id, id)).returning();
  if (!v) { res.status(404).json({ error: "Não encontrado" }); return; }

  res.json({ id: v.id, costPriceCents: v.costPriceCents, salePriceCents: v.salePriceCents });
});

export default router;
