import { Router } from "express";
import { db, productsTable, productVariationsTable } from "@workspace/db";
import { eq, sql, like, and, or, desc, asc, count } from "drizzle-orm";
import { requireAuth } from "../middlewares/auth";
import { invalidateVariationsCache } from "./variations";
import {
  CreateProductBody,
  UpdateProductBody,
  GetProductParams,
  UpdateProductParams,
  DeleteProductParams,
  UploadProductImageParams,
  UploadProductImageBody,
  DeleteProductImageParams,
  ListProductsQueryParams,
} from "@workspace/api-zod";

const router = Router();

function generateSku(code: string, color: string, size: string): string {
  return `${code.toUpperCase()}-${color.toUpperCase()}-${size.toUpperCase()}`;
}

function getStatus(quantity: number, threshold: number): "healthy" | "low" | "zero" {
  if (quantity === 0) return "zero";
  if (quantity <= threshold) return "low";
  return "healthy";
}

async function formatProduct(product: typeof productsTable.$inferSelect) {
  const variations = await db
    .select({ count: count(), totalStock: sql<number>`COALESCE(SUM(${productVariationsTable.quantity}), 0)` })
    .from(productVariationsTable)
    .where(eq(productVariationsTable.productId, product.id));

  return {
    id: product.id,
    code: product.code,
    name: product.name,
    color: product.color,
    imageUrl: product.imageUrl ?? null,
    lowStockThreshold: product.lowStockThreshold,
    createdAt: product.createdAt.toISOString(),
    updatedAt: product.updatedAt.toISOString(),
    variationCount: Number(variations[0]?.count ?? 0),
    totalStock: Number(variations[0]?.totalStock ?? 0),
  };
}

router.get("/products", requireAuth, async (req, res): Promise<void> => {
  const query = ListProductsQueryParams.safeParse(req.query);
  const page = query.success ? (query.data.page ?? 1) : 1;
  const limit = query.success ? (query.data.limit ?? 25) : 25;
  const search = query.success ? (query.data.search ?? "") : "";
  const offset = (page - 1) * limit;

  let whereClause = undefined;
  if (search) {
    whereClause = or(
      like(productsTable.code, `%${search}%`),
      like(productsTable.name, `%${search}%`),
      like(productsTable.color, `%${search}%`)
    );
  }

  const [items, totalResult] = await Promise.all([
    db.select().from(productsTable).where(whereClause).orderBy(desc(productsTable.createdAt)).limit(limit).offset(offset),
    db.select({ count: count() }).from(productsTable).where(whereClause),
  ]);

  const formatted = await Promise.all(items.map(formatProduct));
  res.json({ items: formatted, total: Number(totalResult[0].count), page, limit });
});

router.post("/products", requireAuth, async (req, res): Promise<void> => {
  const parsed = CreateProductBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const [product] = await db.insert(productsTable).values({
    code: parsed.data.code,
    name: parsed.data.name,
    color: parsed.data.color,
    lowStockThreshold: parsed.data.lowStockThreshold ?? 5,
  }).returning();

  res.status(201).json(await formatProduct(product));
});

router.get("/products/:id", requireAuth, async (req, res): Promise<void> => {
  const raw = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const params = GetProductParams.safeParse({ id: parseInt(raw, 10) });
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const [product] = await db.select().from(productsTable).where(eq(productsTable.id, params.data.id));
  if (!product) {
    res.status(404).json({ error: "Product not found" });
    return;
  }

  res.json(await formatProduct(product));
});

router.patch("/products/:id", requireAuth, async (req, res): Promise<void> => {
  const raw = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const params = UpdateProductParams.safeParse({ id: parseInt(raw, 10) });
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const parsed = UpdateProductBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const updates: Record<string, unknown> = {};
  if (parsed.data.code != null) updates.code = parsed.data.code;
  if (parsed.data.name != null) updates.name = parsed.data.name;
  if (parsed.data.color != null) updates.color = parsed.data.color;
  if (parsed.data.lowStockThreshold != null) updates.lowStockThreshold = parsed.data.lowStockThreshold;

  const [product] = await db.update(productsTable).set(updates).where(eq(productsTable.id, params.data.id)).returning();
  if (!product) {
    res.status(404).json({ error: "Product not found" });
    return;
  }

  res.json(await formatProduct(product));
});

router.delete("/products/:id", requireAuth, async (req, res): Promise<void> => {
  const raw = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const params = DeleteProductParams.safeParse({ id: parseInt(raw, 10) });
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  await db.delete(productsTable).where(eq(productsTable.id, params.data.id));
  res.sendStatus(204);
});

router.post("/products/:id/image", requireAuth, async (req, res): Promise<void> => {
  const raw = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const params = UploadProductImageParams.safeParse({ id: parseInt(raw, 10) });
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const parsed = UploadProductImageBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const imageUrl = `data:${parsed.data.mimeType};base64,${parsed.data.imageData}`;
  const [product] = await db.update(productsTable).set({ imageUrl }).where(eq(productsTable.id, params.data.id)).returning();
  if (!product) {
    res.status(404).json({ error: "Product not found" });
    return;
  }

  res.json(await formatProduct(product));
});

router.delete("/products/:id/image", requireAuth, async (req, res): Promise<void> => {
  const raw = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const params = DeleteProductImageParams.safeParse({ id: parseInt(raw, 10) });
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const [product] = await db.update(productsTable).set({ imageUrl: null }).where(eq(productsTable.id, params.data.id)).returning();
  if (!product) {
    res.status(404).json({ error: "Product not found" });
    return;
  }

  res.json(await formatProduct(product));
});

// Variations routes nested under products
router.get("/products/:id/variations", requireAuth, async (req, res): Promise<void> => {
  const raw = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const productId = parseInt(raw, 10);

  const variations = await db
    .select()
    .from(productVariationsTable)
    .where(eq(productVariationsTable.productId, productId))
    .orderBy(asc(productVariationsTable.size));

  const [product] = await db.select().from(productsTable).where(eq(productsTable.id, productId));
  if (!product) {
    res.status(404).json({ error: "Product not found" });
    return;
  }

  const result = variations.map(v => ({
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
  }));

  res.json(result);
});

router.post("/products/:id/variations", requireAuth, async (req, res): Promise<void> => {
  const raw = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const productId = parseInt(raw, 10);

  const [product] = await db.select().from(productsTable).where(eq(productsTable.id, productId));
  if (!product) {
    res.status(404).json({ error: "Product not found" });
    return;
  }

  const parsed = req.body;
  const { size, quantity = 0, externalSku, mode = "add" } = parsed;

  if (!size) {
    res.status(400).json({ error: "Size is required" });
    return;
  }

  const sku = generateSku(product.code, product.color, size);

  // Check if variation already exists
  const [existing] = await db
    .select()
    .from(productVariationsTable)
    .where(and(eq(productVariationsTable.productId, productId), eq(productVariationsTable.size, size)));

  let variation;
  if (existing) {
    const newQty = mode === "replace" ? quantity : existing.quantity + quantity;
    [variation] = await db
      .update(productVariationsTable)
      .set({ quantity: newQty, externalSku: externalSku || existing.externalSku })
      .where(eq(productVariationsTable.id, existing.id))
      .returning();
  } else {
    [variation] = await db
      .insert(productVariationsTable)
      .values({ productId, size, sku, quantity, externalSku: externalSku || null })
      .returning();
  }

  invalidateVariationsCache();

  res.status(201).json({
    id: variation!.id,
    productId: variation!.productId,
    size: variation!.size,
    sku: variation!.sku,
    externalSku: variation!.externalSku ?? null,
    quantity: variation!.quantity,
    status: getStatus(variation!.quantity, product.lowStockThreshold),
    productCode: product.code,
    productName: product.name,
    productColor: product.color,
    productImageUrl: product.imageUrl ?? null,
    createdAt: variation!.createdAt.toISOString(),
    updatedAt: variation!.updatedAt.toISOString(),
  });
});

export { generateSku, getStatus };
export default router;
