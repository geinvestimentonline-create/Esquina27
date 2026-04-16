import { Router } from "express";
import { db, productsTable, productVariationsTable } from "@workspace/db";
import { eq, or, like, desc, asc, count, sql } from "drizzle-orm";
import { requireAuth } from "../middlewares/auth";
import {
  ListAllVariationsQueryParams,
  GetVariationParams,
  UpdateVariationParams,
  UpdateVariationBody,
  DeleteVariationParams,
  ScanVariationQueryParams,
} from "@workspace/api-zod";
import { getStatus } from "./products";

const router = Router();

async function formatVariation(v: typeof productVariationsTable.$inferSelect, product: typeof productsTable.$inferSelect) {
  return {
    id: v.id,
    productId: v.productId,
    size: v.size,
    sku: v.sku,
    externalSku: v.externalSku ?? null,
    quantity: v.quantity,
    status: getStatus(v.quantity, product.lowStockThreshold),
    productCode: product.code,
    productName: product.name,
    productColor: product.color,
    productImageUrl: product.imageUrl ?? null,
    createdAt: v.createdAt.toISOString(),
    updatedAt: v.updatedAt.toISOString(),
  };
}

router.get("/variations", requireAuth, async (req, res): Promise<void> => {
  const query = ListAllVariationsQueryParams.safeParse(req.query);
  const page = query.success ? (query.data.page ?? 1) : 1;
  const limit = query.success ? (query.data.limit ?? 25) : 25;
  const search = query.success ? (query.data.search ?? "") : "";
  const status = query.success ? (query.data.status ?? "") : "";
  const noPhoto = query.success ? (query.data.noPhoto ?? false) : false;
  const noExternalSku = query.success ? (query.data.noExternalSku ?? false) : false;
  const offset = (page - 1) * limit;

  const allVariations = await db
    .select({
      variation: productVariationsTable,
      product: productsTable,
    })
    .from(productVariationsTable)
    .leftJoin(productsTable, eq(productVariationsTable.productId, productsTable.id))
    .orderBy(desc(productVariationsTable.createdAt));

  let filtered = allVariations.filter(r => r.product !== null) as { variation: typeof productVariationsTable.$inferSelect, product: typeof productsTable.$inferSelect }[];

  if (search) {
    const lower = search.toLowerCase();
    filtered = filtered.filter(r =>
      r.product.code.toLowerCase().includes(lower) ||
      r.product.name.toLowerCase().includes(lower) ||
      r.product.color.toLowerCase().includes(lower) ||
      r.variation.sku.toLowerCase().includes(lower) ||
      r.variation.size.toLowerCase().includes(lower) ||
      (r.variation.externalSku?.toLowerCase().includes(lower) ?? false)
    );
  }

  if (status) {
    filtered = filtered.filter(r => {
      const s = getStatus(r.variation.quantity, r.product.lowStockThreshold);
      return s === status;
    });
  }

  if (noPhoto) {
    filtered = filtered.filter(r => !r.product.imageUrl);
  }

  if (noExternalSku) {
    filtered = filtered.filter(r => !r.variation.externalSku);
  }

  const total = filtered.length;
  const paginated = filtered.slice(offset, offset + limit);

  const items = await Promise.all(paginated.map(r => formatVariation(r.variation, r.product)));
  res.json({ items, total, page, limit });
});

router.get("/variations/scan", requireAuth, async (req, res): Promise<void> => {
  const query = ScanVariationQueryParams.safeParse(req.query);
  if (!query.success) {
    res.status(400).json({ error: query.error.message });
    return;
  }

  const code = query.data.code;
  const [found] = await db
    .select({ variation: productVariationsTable, product: productsTable })
    .from(productVariationsTable)
    .leftJoin(productsTable, eq(productVariationsTable.productId, productsTable.id))
    .where(or(eq(productVariationsTable.sku, code), eq(productVariationsTable.externalSku, code)));

  if (!found?.product) {
    res.status(404).json({ error: "Not found" });
    return;
  }

  res.json(await formatVariation(found.variation, found.product));
});

router.get("/variations/:id", requireAuth, async (req, res): Promise<void> => {
  const raw = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const params = GetVariationParams.safeParse({ id: parseInt(raw, 10) });
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const [found] = await db
    .select({ variation: productVariationsTable, product: productsTable })
    .from(productVariationsTable)
    .leftJoin(productsTable, eq(productVariationsTable.productId, productsTable.id))
    .where(eq(productVariationsTable.id, params.data.id));

  if (!found?.product) {
    res.status(404).json({ error: "Not found" });
    return;
  }

  res.json(await formatVariation(found.variation, found.product));
});

router.patch("/variations/:id", requireAuth, async (req, res): Promise<void> => {
  const raw = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const params = UpdateVariationParams.safeParse({ id: parseInt(raw, 10) });
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const parsed = UpdateVariationBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const updates: Record<string, unknown> = {};
  if (parsed.data.size != null) updates.size = parsed.data.size;
  if (parsed.data.quantity != null) updates.quantity = parsed.data.quantity;
  if (parsed.data.externalSku != null) updates.externalSku = parsed.data.externalSku;

  const [variation] = await db.update(productVariationsTable).set(updates).where(eq(productVariationsTable.id, params.data.id)).returning();
  if (!variation) {
    res.status(404).json({ error: "Not found" });
    return;
  }

  const [product] = await db.select().from(productsTable).where(eq(productsTable.id, variation.productId));
  res.json(await formatVariation(variation, product!));
});

router.delete("/variations/:id", requireAuth, async (req, res): Promise<void> => {
  const raw = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const params = DeleteVariationParams.safeParse({ id: parseInt(raw, 10) });
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  await db.delete(productVariationsTable).where(eq(productVariationsTable.id, params.data.id));
  res.sendStatus(204);
});

export default router;
