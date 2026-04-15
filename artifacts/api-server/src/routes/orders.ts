import { Router } from "express";
import { db, productsTable, productVariationsTable, ordersTable, orderItemsTable, usersTable } from "@workspace/db";
import { eq, desc, sum, count, inArray } from "drizzle-orm";
import { requireAuth } from "../middlewares/auth";

const router = Router();

function centsToReal(cents: number): string {
  return (cents / 100).toFixed(2);
}

function formatOrder(order: typeof ordersTable.$inferSelect, items: any[], userName: string) {
  return {
    id: order.id,
    orderNumber: order.orderNumber,
    customerName: order.customerName ?? null,
    status: order.status,
    notes: order.notes ?? null,
    totalCents: order.totalCents,
    costTotalCents: order.costTotalCents,
    total: centsToReal(order.totalCents),
    costTotal: centsToReal(order.costTotalCents),
    profit: centsToReal(order.totalCents - order.costTotalCents),
    userName,
    items,
    createdAt: order.createdAt.toISOString(),
    updatedAt: order.updatedAt.toISOString(),
  };
}

function formatItem(item: typeof orderItemsTable.$inferSelect) {
  return {
    id: item.id,
    variationId: item.variationId ?? null,
    sku: item.sku,
    productName: item.productName,
    productColor: item.productColor,
    size: item.size,
    quantity: item.quantity,
    unitPriceCents: item.unitPriceCents,
    costPriceCents: item.costPriceCents,
    unitPrice: centsToReal(item.unitPriceCents),
    costPrice: centsToReal(item.costPriceCents),
    subtotalCents: item.unitPriceCents * item.quantity,
    subtotal: centsToReal(item.unitPriceCents * item.quantity),
  };
}

async function getOrderWithItems(orderId: number) {
  const [order] = await db.select().from(ordersTable).where(eq(ordersTable.id, orderId));
  if (!order) return null;

  const items = await db.select().from(orderItemsTable).where(eq(orderItemsTable.orderId, orderId));
  const [user] = await db.select().from(usersTable).where(eq(usersTable.id, order.userId));

  return formatOrder(order, items.map(formatItem), user?.displayName ?? user?.username ?? "");
}

async function generateOrderNumber(): Promise<string> {
  const [last] = await db.select().from(ordersTable).orderBy(desc(ordersTable.id)).limit(1);
  const nextId = last ? last.id + 1 : 1;
  return `PED-${String(nextId).padStart(5, "0")}`;
}

router.get("/orders/summary", requireAuth, async (req, res): Promise<void> => {
  const rows = await db.select({
    totalCents: sum(ordersTable.totalCents),
    costTotalCents: sum(ordersTable.costTotalCents),
    count: count(),
  }).from(ordersTable).where(eq(ordersTable.status, "closed"));

  const openRows = await db.select({ count: count() }).from(ordersTable).where(eq(ordersTable.status, "open"));

  const totalCents = Number(rows[0]?.totalCents ?? 0);
  const costTotalCents = Number(rows[0]?.costTotalCents ?? 0);
  const closedCount = Number(rows[0]?.count ?? 0);
  const openCount = Number(openRows[0]?.count ?? 0);
  const profitCents = totalCents - costTotalCents;
  const avgTicketCents = closedCount > 0 ? Math.round(totalCents / closedCount) : 0;

  res.json({
    totalCents,
    costTotalCents,
    profitCents,
    avgTicketCents,
    closedCount,
    openCount,
    total: centsToReal(totalCents),
    costTotal: centsToReal(costTotalCents),
    profit: centsToReal(profitCents),
    avgTicket: centsToReal(avgTicketCents),
    margin: totalCents > 0 ? ((profitCents / totalCents) * 100).toFixed(1) : "0.0",
  });
});

router.get("/orders", requireAuth, async (req, res): Promise<void> => {
  const page = parseInt(String(req.query.page ?? "1"), 10);
  const limit = parseInt(String(req.query.limit ?? "20"), 10);
  const offset = (page - 1) * limit;

  const all = await db.select({
    order: ordersTable,
    user: usersTable,
  })
    .from(ordersTable)
    .leftJoin(usersTable, eq(ordersTable.userId, usersTable.id))
    .orderBy(desc(ordersTable.createdAt));

  const total = all.length;
  const paginated = all.slice(offset, offset + limit);

  const items = paginated.map(r => formatOrder(r.order, [], r.user?.displayName ?? r.user?.username ?? ""));

  res.json({ items, total, page, limit });
});

router.get("/orders/:id", requireAuth, async (req, res): Promise<void> => {
  const id = parseInt(req.params.id, 10);
  if (isNaN(id)) { res.status(400).json({ error: "ID inválido" }); return; }

  const order = await getOrderWithItems(id);
  if (!order) { res.status(404).json({ error: "Pedido não encontrado" }); return; }

  res.json(order);
});

router.post("/orders", requireAuth, async (req, res): Promise<void> => {
  const userId = req.session!.userId!;
  const { customerName, notes, items } = req.body;

  if (!items || !Array.isArray(items) || items.length === 0) {
    res.status(400).json({ error: "Pedido precisa ter pelo menos 1 item" });
    return;
  }

  const variationIds: number[] = items.map((i: any) => Number(i.variationId));
  const variations = await db.select({
    variation: productVariationsTable,
    product: productsTable,
  })
    .from(productVariationsTable)
    .leftJoin(productsTable, eq(productVariationsTable.productId, productsTable.id))
    .where(inArray(productVariationsTable.id, variationIds));

  const variationMap = new Map(variations.map(v => [v.variation.id, v]));

  let totalCents = 0;
  let costTotalCents = 0;
  const resolvedItems: {
    variationId: number; sku: string; productName: string; productColor: string;
    size: string; quantity: number; unitPriceCents: number; costPriceCents: number;
  }[] = [];

  for (const item of items) {
    const row = variationMap.get(item.variationId);
    if (!row?.product) {
      res.status(400).json({ error: `Variação ${item.variationId} não encontrada` });
      return;
    }
    const qty = parseInt(String(item.quantity), 10);
    const unitPrice = parseInt(String(item.unitPriceCents ?? row.variation.salePriceCents ?? 0), 10);
    const costPrice = parseInt(String(item.costPriceCents ?? row.variation.costPriceCents ?? 0), 10);

    totalCents += unitPrice * qty;
    costTotalCents += costPrice * qty;

    resolvedItems.push({
      variationId: item.variationId,
      sku: row.variation.sku,
      productName: row.product.name,
      productColor: row.product.color,
      size: row.variation.size,
      quantity: qty,
      unitPriceCents: unitPrice,
      costPriceCents: costPrice,
    });
  }

  const orderNumber = await generateOrderNumber();

  const [order] = await db.insert(ordersTable).values({
    orderNumber,
    customerName: customerName ?? null,
    notes: notes ?? null,
    userId,
    status: "open",
    totalCents,
    costTotalCents,
  }).returning();

  await db.insert(orderItemsTable).values(resolvedItems.map(i => ({ ...i, orderId: order.id })));

  const full = await getOrderWithItems(order.id);
  res.status(201).json(full);
});

router.patch("/orders/:id", requireAuth, async (req, res): Promise<void> => {
  const id = parseInt(req.params.id, 10);
  if (isNaN(id)) { res.status(400).json({ error: "ID inválido" }); return; }

  const [existing] = await db.select().from(ordersTable).where(eq(ordersTable.id, id));
  if (!existing) { res.status(404).json({ error: "Pedido não encontrado" }); return; }

  const { status, customerName, notes } = req.body;
  const updates: Partial<typeof ordersTable.$inferInsert> = {};
  if (status) updates.status = status;
  if (customerName !== undefined) updates.customerName = customerName;
  if (notes !== undefined) updates.notes = notes;

  await db.update(ordersTable).set(updates).where(eq(ordersTable.id, id));

  const full = await getOrderWithItems(id);
  res.json(full);
});

router.delete("/orders/:id", requireAuth, async (req, res): Promise<void> => {
  if (req.session!.role !== "master") { res.status(403).json({ error: "Apenas master pode excluir pedidos" }); return; }

  const id = parseInt(req.params.id, 10);
  if (isNaN(id)) { res.status(400).json({ error: "ID inválido" }); return; }

  await db.delete(ordersTable).where(eq(ordersTable.id, id));
  res.sendStatus(204);
});

router.patch("/variations/:id/prices", requireAuth, async (req, res): Promise<void> => {
  if (req.session!.role !== "master") { res.status(403).json({ error: "Apenas master pode editar preços" }); return; }

  const id = parseInt(req.params.id, 10);
  if (isNaN(id)) { res.status(400).json({ error: "ID inválido" }); return; }

  const { costPriceCents, salePriceCents } = req.body;
  const updates: Partial<typeof productVariationsTable.$inferInsert> = {};
  if (costPriceCents !== undefined) updates.costPriceCents = parseInt(String(costPriceCents), 10);
  if (salePriceCents !== undefined) updates.salePriceCents = parseInt(String(salePriceCents), 10);

  const [variation] = await db.update(productVariationsTable)
    .set(updates)
    .where(eq(productVariationsTable.id, id))
    .returning();

  if (!variation) { res.status(404).json({ error: "Variação não encontrada" }); return; }

  res.json({ id: variation.id, costPriceCents: variation.costPriceCents, salePriceCents: variation.salePriceCents });
});

export default router;
