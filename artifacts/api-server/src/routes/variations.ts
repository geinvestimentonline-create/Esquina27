import { Router } from "express";
import { db, productsTable, productVariationsTable } from "@workspace/db";
import { eq, or, ilike, desc, count, sql, and, isNull } from "drizzle-orm";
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
import { logger } from "../lib/logger";

const router = Router();

// ---------------------------------------------------------------------------
// In-memory response cache for GET /variations (no filters)
// This eliminates the 2-second cold-start DB round-trip on every page load.
// ---------------------------------------------------------------------------
type FormattedVariation = Awaited<ReturnType<typeof formatVariation>>;

interface VariationsCache {
  all: FormattedVariation[];
  ts: number;
}

let variationsCache: VariationsCache | null = null;
const CACHE_TTL_MS = 90_000; // stale-while-revalidate threshold
let _cacheRefreshing = false; // stampede guard

export async function populateVariationsCache(): Promise<void> {
  if (_cacheRefreshing) return; // another refresh already in flight
  _cacheRefreshing = true;
  try {
    const rows = await db
      .select({ variation: productVariationsTable, product: productsTable })
      .from(productVariationsTable)
      .innerJoin(productsTable, eq(productVariationsTable.productId, productsTable.id))
      .orderBy(desc(productVariationsTable.createdAt));

    const items = await Promise.all(rows.map(r => formatVariation(r.variation, r.product)));
    variationsCache = { all: items, ts: Date.now() };
    logger.info({ count: items.length }, "Variations cache populated");
  } catch (err) {
    logger.warn({ err }, "Failed to populate variations cache — will fallback to DB on next request");
  } finally {
    _cacheRefreshing = false;
  }
}

export function invalidateVariationsCache() {
  variationsCache = null;
  // Immediately kick off a background repopulation so cache is warm again quickly
  populateVariationsCache().catch(() => {});
}

// Background auto-refresh: refresh stale cache without blocking requests
function startCacheAutoRefresh() {
  setInterval(() => {
    if (variationsCache && Date.now() - variationsCache.ts > CACHE_TTL_MS) {
      populateVariationsCache().catch(() => {});
    }
  }, 30_000);
}

startCacheAutoRefresh();

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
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

function matchesSearch(v: FormattedVariation, q: string) {
  return (
    v.sku.toLowerCase().includes(q) ||
    v.productName.toLowerCase().includes(q) ||
    v.productCode.toLowerCase().includes(q) ||
    v.productColor.toLowerCase().includes(q) ||
    v.size.toLowerCase().includes(q) ||
    (v.externalSku ?? "").toLowerCase().includes(q)
  );
}

// ---------------------------------------------------------------------------
// Routes
// ---------------------------------------------------------------------------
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

    const hasFilters = !!(search || statusFilter || noPhoto || noExternalSku);

    // -----------------------------------------------------------------------
    // FAST PATH: serve from in-memory cache when no filters active
    // Uses stale-while-revalidate: serve even stale cache, refresh in background
    // -----------------------------------------------------------------------
    if (!hasFilters && variationsCache) {
      const age = Date.now() - variationsCache.ts;
      // Trigger background refresh if stale, but STILL serve from cache
      if (age > CACHE_TTL_MS) {
        logger.info({ age }, "Variations cache stale — refreshing in background");
        populateVariationsCache().catch(() => {});
      }
      const all = variationsCache.all;
      const items = limit >= all.length ? all : all.slice(offset, offset + limit);
      res.json({ items, total: all.length, page, limit, cached: true });
      return;
    }

    logger.info({ hasFilters, hasCacheData: !!variationsCache }, "Variations cache MISS — hitting DB");

    // -----------------------------------------------------------------------
    // SLOW PATH: query database (cache not yet populated or filters active)
    // -----------------------------------------------------------------------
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

    const [countRow] = await db
      .select({ total: count() })
      .from(productVariationsTable)
      .innerJoin(productsTable, eq(productVariationsTable.productId, productsTable.id))
      .where(whereClause);

    const total = countRow?.total ?? 0;

    const rows = await db
      .select({ variation: productVariationsTable, product: productsTable })
      .from(productVariationsTable)
      .innerJoin(productsTable, eq(productVariationsTable.productId, productsTable.id))
      .where(whereClause)
      .orderBy(desc(productVariationsTable.createdAt))
      .limit(limit)
      .offset(offset);

    const items = await Promise.all(rows.map(r => formatVariation(r.variation, r.product)));

    // If no filters, update the cache with the full dataset
    if (!hasFilters && limit >= 1000) {
      populateVariationsCache().catch(() => {});
    }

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
  if (parsed.data.sku != null) updates.sku = parsed.data.sku;
  if (parsed.data.quantity != null) updates.quantity = parsed.data.quantity;
  if ("externalSku" in parsed.data) updates.externalSku = parsed.data.externalSku ?? null;

  const [variation] = await db.update(productVariationsTable).set(updates).where(eq(productVariationsTable.id, params.data.id)).returning();
  if (!variation) {
    res.status(404).json({ error: "Not found" });
    return;
  }

  invalidateVariationsCache();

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
  invalidateVariationsCache();
  res.sendStatus(204);
});

export default router;
