import { Router } from "express";
import { db, activityLogsTable, usersTable, productVariationsTable, productsTable } from "@workspace/db";
import { eq, desc, count } from "drizzle-orm";
import { requireAuth } from "../middlewares/auth";
import { ListHistoryQueryParams } from "@workspace/api-zod";

const router = Router();

router.get("/history", requireAuth, async (req, res): Promise<void> => {
  const query = ListHistoryQueryParams.safeParse(req.query);
  const page = query.success ? (query.data.page ?? 1) : 1;
  const limit = query.success ? (query.data.limit ?? 25) : 25;
  const offset = (page - 1) * limit;

  const [items, totalResult] = await Promise.all([
    db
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
      .limit(limit)
      .offset(offset),
    db.select({ count: count() }).from(activityLogsTable),
  ]);

  const formatted = items.map(r => ({
    id: r.log.id,
    action: r.log.action,
    userId: r.log.userId,
    userName: r.user?.name ?? "Sistema",
    variationId: r.log.variationId ?? null,
    variationSku: r.variation?.sku ?? null,
    productName: r.product?.name ?? null,
    productColor: r.product?.color ?? null,
    size: r.variation?.size ?? null,
    quantity: r.log.quantity ?? null,
    note: r.log.note ?? null,
    createdAt: r.log.createdAt.toISOString(),
  }));

  res.json({ items: formatted, total: Number(totalResult[0].count), page, limit });
});

export default router;
