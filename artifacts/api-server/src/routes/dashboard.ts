import { Router } from "express";
import { db, productsTable, productVariationsTable, stockMovementsTable, activityLogsTable, usersTable } from "@workspace/db";
import { eq, desc, count, sql, and, gte, lt } from "drizzle-orm";
import { requireAuth } from "../middlewares/auth";

const router = Router();

router.get("/dashboard/summary", requireAuth, async (_req, res): Promise<void> => {
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

  const [
    productsResult,
    variationsResult,
  ] = await Promise.all([
    db.select({ count: count() }).from(productsTable),
    db.select({
      count: count(),
      totalStock: sql<number>`COALESCE(SUM(${productVariationsTable.quantity}), 0)`,
    }).from(productVariationsTable),
  ]);

  const allVariations = await db
    .select({
      quantity: productVariationsTable.quantity,
      lowStockThreshold: productsTable.lowStockThreshold,
    })
    .from(productVariationsTable)
    .leftJoin(productsTable, eq(productVariationsTable.productId, productsTable.id));

  let lowStockCount = 0;
  let zeroStockCount = 0;
  for (const v of allVariations) {
    if (v.quantity === 0) zeroStockCount++;
    else if (v.quantity <= (v.lowStockThreshold ?? 5)) lowStockCount++;
  }

  const todayExits = await db
    .select({
      quantity: stockMovementsTable.quantity,
      costPriceCents: productVariationsTable.costPriceCents,
    })
    .from(stockMovementsTable)
    .leftJoin(productVariationsTable, eq(stockMovementsTable.variationId, productVariationsTable.id))
    .where(and(eq(stockMovementsTable.type, "exit"), gte(stockMovementsTable.createdAt, startOfToday)));

  const monthExits = await db
    .select({
      quantity: stockMovementsTable.quantity,
      costPriceCents: productVariationsTable.costPriceCents,
    })
    .from(stockMovementsTable)
    .leftJoin(productVariationsTable, eq(stockMovementsTable.variationId, productVariationsTable.id))
    .where(and(eq(stockMovementsTable.type, "exit"), gte(stockMovementsTable.createdAt, startOfMonth)));

  const unitsSoldToday = todayExits.reduce((sum, m) => sum + m.quantity, 0);
  const unitsSoldMonth = monthExits.reduce((sum, m) => sum + m.quantity, 0);
  const costTodayCents = todayExits.reduce((sum, m) => sum + m.quantity * (m.costPriceCents ?? 0), 0);
  const costMonthCents = monthExits.reduce((sum, m) => sum + m.quantity * (m.costPriceCents ?? 0), 0);

  res.json({
    totalProducts: Number(productsResult[0].count),
    totalVariations: Number(variationsResult[0].count),
    totalUnits: Number(variationsResult[0].totalStock),
    lowStockCount,
    zeroStockCount,
    unitsSoldToday,
    unitsSoldMonth,
    costTodayCents,
    costMonthCents,
  });
});

router.get("/dashboard/recent-activity", requireAuth, async (req, res): Promise<void> => {
  const limit = parseInt((req.query.limit as string) || "10", 10);

  const items = await db
    .select({
      log: activityLogsTable,
      user: usersTable,
      variation: productVariationsTable,
      product: productsTable,
    })
    .from(activityLogsTable)
    .leftJoin(usersTable, eq(activityLogsTable.userId, usersTable.id))
    .leftJoin(productVariationsTable, eq(activityLogsTable.variationId, productVariationsTable.id))
    .leftJoin(productsTable, eq(productVariationsTable.productId, productsTable.id))
    .orderBy(desc(activityLogsTable.createdAt))
    .limit(limit);

  const result = items.map(r => ({
    id: r.log.id,
    action: r.log.action,
    userName: r.user?.name ?? "Sistema",
    productName: r.product?.name ?? null,
    productColor: r.product?.color ?? null,
    size: r.variation?.size ?? null,
    quantity: r.log.quantity ?? null,
    note: r.log.note ?? null,
    createdAt: r.log.createdAt.toISOString(),
  }));

  res.json(result);
});

router.get("/dashboard/top-products", requireAuth, async (req, res): Promise<void> => {
  const period = (req.query.period as string) || "today";
  const limit = parseInt((req.query.limit as string) || "5", 10);
  const now = new Date();

  let startDate: Date;
  if (period === "today") {
    startDate = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  } else {
    startDate = new Date(now.getFullYear(), now.getMonth(), 1);
  }

  const movements = await db
    .select({
      variationId: stockMovementsTable.variationId,
      totalSold: sql<number>`SUM(${stockMovementsTable.quantity})`,
    })
    .from(stockMovementsTable)
    .where(and(eq(stockMovementsTable.type, "exit"), gte(stockMovementsTable.createdAt, startDate)))
    .groupBy(stockMovementsTable.variationId)
    .orderBy(sql`SUM(${stockMovementsTable.quantity}) DESC`)
    .limit(limit);

  const result = await Promise.all(movements.map(async m => {
    const [v] = await db.select().from(productVariationsTable).where(eq(productVariationsTable.id, m.variationId));
    if (!v) return null;
    const [p] = await db.select().from(productsTable).where(eq(productsTable.id, v.productId));
    if (!p) return null;
    return {
      productId: p.id,
      productName: p.name,
      productCode: p.code,
      productColor: p.color,
      productImageUrl: p.imageUrl ?? null,
      totalSold: Number(m.totalSold),
    };
  }));

  res.json(result.filter(Boolean));
});

router.get("/dashboard/low-stock", requireAuth, async (_req, res): Promise<void> => {
  const allVariations = await db
    .select({
      variation: productVariationsTable,
      product: productsTable,
    })
    .from(productVariationsTable)
    .leftJoin(productsTable, eq(productVariationsTable.productId, productsTable.id));

  const lowStock = allVariations
    .filter(r => r.product && r.variation.quantity <= r.product.lowStockThreshold)
    .map(r => ({
      id: r.variation.id,
      productId: r.variation.productId,
      size: r.variation.size,
      sku: r.variation.sku,
      externalSku: r.variation.externalSku ?? null,
      quantity: r.variation.quantity,
      status: r.variation.quantity === 0 ? "zero" : "low",
      productCode: r.product!.code,
      productName: r.product!.name,
      productColor: r.product!.color,
      productImageUrl: r.product!.imageUrl ?? null,
      createdAt: r.variation.createdAt.toISOString(),
      updatedAt: r.variation.updatedAt.toISOString(),
    }));

  res.json(lowStock);
});

export default router;
