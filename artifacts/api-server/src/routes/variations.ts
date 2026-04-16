import { Router } from "express";
import { db, productsTable, productVariationsTable } from "@workspace/db";
import { eq, or, like, ilike, desc, asc, count, sql, and, isNull, isNotNull } from "drizzle-orm";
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
    createdAt: v.createdAt instanceof Date ? v.createdAt.toISOString() : String(v.createdAt ?? ""),
    updatedAt: v.updatedAt instanceof Date ? v.updatedAt.toISOString() : String(v.updatedAt ?? ""),
  };
}

router.get("/variations", requireAuth, async (req, res, next): Promise<void> => {
  try {
    const query = ListAllVariationsQueryParams.safeParse(req.query);
    const page = query.success ? (query.data.page ?? 1) : 1;
    const limit = query.success ? Math.max(1, query.data.limit ?? 25) : 25;
    const search = query.success ? (query.data.search ?? "") : "";
    const statusFilter = query.success ? (query.data.status ?? "") : "";
    const noPhoto = query.success ? (query.data.noPhoto ?? false) : false;
    const noExternalSku = query.success ? (query.data.noExternalSku ?? false) : false;
    const offset = (Math.max(1, page) - 1) * limit;

    // Build WHERE conditions
    const conditions: ReturnType<typeof eq>[] = [];

    if (search) {
      const pat = `%${search}%`;
      conditions.push(
        or(
          ilike(productsTable.code, pat),
          ilike(productsTable.name, pat),
          ilike(productsTable.color, pat),
          ilike(productVariationsTable.sku, pat),
          ilike(productVariationsTable.size, pat),
          ilike(productVariationsTable.externalSku, pat),
        ) as ReturnType<typeof eq>
      );
    }

    if (statusFilter === "zero") {
      conditions.push(sql`${productVariationsTable.quantity} = 0` as unknown as ReturnType<typeof eq>);
    } else if (statusFilter === "low") {
      conditions.push(sql`${productVariationsTable.quantity} > 0 AND ${productVariationsTable.quantity} < ${productsTable.lowStockThreshold}` as unknown as ReturnType<typeof eq>);
    } else if (statusFilter === "healthy") {
      conditions.push(sql`${productVariationsTable.quantity} >= ${productsTable.lowStockThreshold}` as unknown as ReturnType<typeof eq>);
    }

    if (noPhoto) {
      conditions.push(isNull(productsTable.imageUrl) as unknown as ReturnType<typeof eq>);
    }

    if (noExternalSku) {
      conditions.push(isNull(productVariationsTable.externalSku) as unknown as ReturnType<typeof eq>);
    }

    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

    // Count total matching
    const [countRow] = await db
      .select({ total: count() })
      .from(productVariationsTable)
      .innerJoin(productsTable, eq(productVariationsTable.productId, productsTable.id))
      .where(whereClause);

    const total = countRow?.total ?? 0;

    // Fetch paginated rows
    const rows = await db
      .select({ variation: productVariationsTable, product: productsTable })
      .from(productVariationsTable)
      .innerJoin(productsTable, eq(productVariationsTable.productId, productsTable.id))
      .where(whereClause)
      .orderBy(desc(productVariationsTable.createdAt))
      .limit(limit)
      .offset(offset);

    const items = await Promise.all(rows.map(r => formatVariation(r.variation, r.product)));
    res.json({ items, total, page, limit });
  } catch (err) {
    next(err);
  }
});

router.get("/variations/scan", requireAuth, async (req, res): Promise<void> => {
  const query = ScanVariationQueryParams.safeParse(req.query);
  if (!query.success) {
    res.status(400).json({ error: query.error.message });
    return;
  }

  const code = query.data.code.trim();

  // Priority 1: exact SKU match
  // Priority 2: exact external SKU (barcode) match
  // Priority 3: first variation whose product code matches (case-insensitive)
  let found = await db
    .select({ variation: productVariationsTable, product: productsTable })
    .from(productVariationsTable)
    .innerJoin(productsTable, eq(productVariationsTable.productId, productsTable.id))
    .where(eq(productVariationsTable.sku, code))
    .limit(1)
    .then(rows => rows[0] ?? null);

  if (!found) {
    found = await db
      .select({ variation: productVariationsTable, product: productsTable })
      .from(productVariationsTable)
      .innerJoin(productsTable, eq(productVariationsTable.productId, productsTable.id))
      .where(eq(productVariationsTable.externalSku, code))
      .limit(1)
      .then(rows => rows[0] ?? null);
  }

  if (!found) {
    found = await db
      .select({ variation: productVariationsTable, product: productsTable })
      .from(productVariationsTable)
      .innerJoin(productsTable, eq(productVariationsTable.productId, productsTable.id))
      .where(ilike(productsTable.code, code))
      .orderBy(desc(productVariationsTable.createdAt))
      .limit(1)
      .then(rows => rows[0] ?? null);
  }

  if (!found) {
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
