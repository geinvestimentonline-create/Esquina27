import { Router } from "express";
import { db, productVariationsTable, productsTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import { requireAuth } from "../middlewares/auth";
import { CreateSkuLinkBody, DeleteSkuLinkParams } from "@workspace/api-zod";

const router = Router();

// SKU Links are stored as externalSku on variations
// We expose them as a virtual collection

router.get("/sku-links", requireAuth, async (_req, res): Promise<void> => {
  const linked = await db
    .select({
      variation: productVariationsTable,
      product: productsTable,
    })
    .from(productVariationsTable)
    .leftJoin(productsTable, eq(productVariationsTable.productId, productsTable.id))
    .where(eq(productVariationsTable.externalSku, productVariationsTable.externalSku));

  const result = linked
    .filter(r => r.product && r.variation.externalSku)
    .map(r => ({
      id: r.variation.id,
      variationId: r.variation.id,
      externalSku: r.variation.externalSku!,
      variationSku: r.variation.sku,
      productName: r.product!.name,
      productColor: r.product!.color,
      size: r.variation.size,
      createdAt: r.variation.createdAt.toISOString(),
    }));

  res.json(result);
});

router.post("/sku-links", requireAuth, async (req, res): Promise<void> => {
  const parsed = CreateSkuLinkBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const { variationId, externalSku } = parsed.data;
  const [variation] = await db
    .update(productVariationsTable)
    .set({ externalSku })
    .where(eq(productVariationsTable.id, variationId))
    .returning();

  if (!variation) {
    res.status(404).json({ error: "Variation not found" });
    return;
  }

  const [product] = await db.select().from(productsTable).where(eq(productsTable.id, variation.productId));

  res.status(201).json({
    id: variation.id,
    variationId: variation.id,
    externalSku: variation.externalSku!,
    variationSku: variation.sku,
    productName: product?.name ?? "",
    productColor: product?.color ?? "",
    size: variation.size,
    createdAt: variation.createdAt.toISOString(),
  });
});

router.delete("/sku-links/:id", requireAuth, async (req, res): Promise<void> => {
  const raw = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const params = DeleteSkuLinkParams.safeParse({ id: parseInt(raw, 10) });
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  await db.update(productVariationsTable).set({ externalSku: null }).where(eq(productVariationsTable.id, params.data.id));
  res.sendStatus(204);
});

export default router;
