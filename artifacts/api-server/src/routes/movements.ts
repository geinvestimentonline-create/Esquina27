import { Router } from "express";
import { db, productsTable, productVariationsTable, stockMovementsTable, activityLogsTable, usersTable } from "@workspace/db";
import { eq, desc, count, sql } from "drizzle-orm";
import { requireAuth } from "../middlewares/auth";
import { CreateMovementBody, ListMovementsQueryParams } from "@workspace/api-zod";
import { broadcast } from "../lib/sse";
import { invalidateVariationsCache } from "./variations";

const router = Router();

router.get("/movements", requireAuth, async (req, res): Promise<void> => {
  const query = ListMovementsQueryParams.safeParse(req.query);
  const page = query.success ? (query.data.page ?? 1) : 1;
  const limit = query.success ? (query.data.limit ?? 25) : 25;
  const offset = (page - 1) * limit;

  const [items, totalResult] = await Promise.all([
    db
      .select({
        movement: stockMovementsTable,
        variation: productVariationsTable,
        product: productsTable,
        user: usersTable,
      })
      .from(stockMovementsTable)
      .leftJoin(productVariationsTable, eq(stockMovementsTable.variationId, productVariationsTable.id))
      .leftJoin(productsTable, eq(productVariationsTable.productId, productsTable.id))
      .leftJoin(usersTable, eq(stockMovementsTable.userId, usersTable.id))
      .orderBy(desc(stockMovementsTable.createdAt))
      .limit(limit)
      .offset(offset),
    db.select({ count: count() }).from(stockMovementsTable),
  ]);

  const formatted = items.map(r => ({
    id: r.movement.id,
    variationId: r.movement.variationId,
    userId: r.movement.userId,
    type: r.movement.type,
    quantity: r.movement.quantity,
    note: r.movement.note ?? null,
    createdAt: r.movement.createdAt.toISOString(),
    variationSku: r.variation?.sku ?? "",
    productName: r.product?.name ?? "",
    productColor: r.product?.color ?? "",
    productCode: r.product?.code ?? "",
    size: r.variation?.size ?? "",
    userName: r.user?.name ?? "",
  }));

  res.json({ items: formatted, total: Number(totalResult[0].count), page, limit });
});

router.post("/movements", requireAuth, async (req, res): Promise<void> => {
  const parsed = CreateMovementBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const userId = req.session!.userId!;
  const { variationId, type, quantity, note } = parsed.data;

  // Get current variation
  const [variation] = await db.select().from(productVariationsTable).where(eq(productVariationsTable.id, variationId));
  if (!variation) {
    res.status(404).json({ error: "Variation not found" });
    return;
  }

  // Prevent negative stock
  if (type === "exit" && variation.quantity < quantity) {
    res.status(400).json({ error: "Insufficient stock" });
    return;
  }

  const newQty = type === "entry" ? variation.quantity + quantity : variation.quantity - quantity;

  // Update stock
  await db.update(productVariationsTable).set({ quantity: newQty }).where(eq(productVariationsTable.id, variationId));
  invalidateVariationsCache();

  // Record movement
  const [movement] = await db.insert(stockMovementsTable).values({ variationId, userId, type, quantity, note: note || null }).returning();

  // Log activity
  const actionLabel = type === "entry" ? "Entrada de estoque" : "Saída de estoque";
  await db.insert(activityLogsTable).values({
    userId,
    action: actionLabel,
    variationId,
    quantity,
    note: note || null,
  });

  const [product] = await db.select().from(productsTable).where(eq(productsTable.id, variation.productId));
  const [user] = await db.select().from(usersTable).where(eq(usersTable.id, userId));

  res.status(201).json({
    id: movement.id,
    variationId: movement.variationId,
    userId: movement.userId,
    type: movement.type,
    quantity: movement.quantity,
    note: movement.note ?? null,
    createdAt: movement.createdAt.toISOString(),
    variationSku: variation.sku,
    productName: product?.name ?? "",
    productColor: product?.color ?? "",
    productCode: product?.code ?? "",
    size: variation.size,
    userName: user?.name ?? "",
  });
  broadcast("stock");
});

// Adjustment: sets stock to an exact count (correction)
router.post("/adjustments", requireAuth, async (req, res): Promise<void> => {
  const { variationId, newQuantity, note } = req.body;
  if (typeof variationId !== "number" || typeof newQuantity !== "number" || newQuantity < 0) {
    res.status(400).json({ error: "variationId (number) e newQuantity (≥0) são obrigatórios" });
    return;
  }

  const userId = req.session!.userId!;

  const [variation] = await db.select().from(productVariationsTable).where(eq(productVariationsTable.id, variationId));
  if (!variation) {
    res.status(404).json({ error: "Variation not found" });
    return;
  }

  const diff = newQuantity - variation.quantity;

  await db.update(productVariationsTable).set({ quantity: newQuantity }).where(eq(productVariationsTable.id, variationId));
  invalidateVariationsCache();

  const [movement] = await db.insert(stockMovementsTable).values({
    variationId,
    userId,
    type: "adjustment",
    quantity: newQuantity,
    note: note || null,
  }).returning();

  const diffLabel = diff === 0 ? "sem alteração" : diff > 0 ? `+${diff}` : String(diff);
  await db.insert(activityLogsTable).values({
    userId,
    action: "Ajuste de inventário",
    variationId,
    quantity: Math.abs(diff),
    note: `Contagem: ${newQuantity} (${diffLabel})${note ? ` — ${note}` : ""}`,
  });

  const [product] = await db.select().from(productsTable).where(eq(productsTable.id, variation.productId));
  const [user] = await db.select().from(usersTable).where(eq(usersTable.id, userId));

  res.status(201).json({
    id: movement.id,
    variationId: movement.variationId,
    type: "adjustment",
    previousQuantity: variation.quantity,
    newQuantity,
    diff,
    note: movement.note ?? null,
    createdAt: movement.createdAt.toISOString(),
    variationSku: variation.sku,
    productName: product?.name ?? "",
    size: variation.size,
    userName: user?.name ?? "",
  });
  broadcast("stock");
});

export default router;
