import { pgTable, text, serial, timestamp, integer } from "drizzle-orm/pg-core";
import { z } from "zod/v4";
import { productVariationsTable } from "./products";
import { usersTable } from "./users";

export const ordersTable = pgTable("orders", {
  id: serial("id").primaryKey(),
  orderNumber: text("order_number").notNull(),
  customerName: text("customer_name"),
  status: text("status").notNull().default("open"), // 'open' | 'closed' | 'cancelled'
  notes: text("notes"),
  userId: integer("user_id").references(() => usersTable.id).notNull(),
  totalCents: integer("total_cents").notNull().default(0),
  costTotalCents: integer("cost_total_cents").notNull().default(0),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
});

export const orderItemsTable = pgTable("order_items", {
  id: serial("id").primaryKey(),
  orderId: integer("order_id").references(() => ordersTable.id, { onDelete: "cascade" }).notNull(),
  variationId: integer("variation_id").references(() => productVariationsTable.id, { onDelete: "set null" }),
  sku: text("sku").notNull(),
  productName: text("product_name").notNull(),
  productColor: text("product_color").notNull(),
  size: text("size").notNull(),
  quantity: integer("quantity").notNull(),
  unitPriceCents: integer("unit_price_cents").notNull().default(0),
  costPriceCents: integer("cost_price_cents").notNull().default(0),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export type Order = typeof ordersTable.$inferSelect;
export type OrderItem = typeof orderItemsTable.$inferSelect;

export const orderStatusLabels: Record<string, string> = {
  open: "Aberto",
  closed: "Fechado",
  cancelled: "Cancelado",
};

export const insertOrderSchema = z.object({
  customerName: z.string().optional(),
  notes: z.string().optional(),
  items: z.array(z.object({
    variationId: z.number().int(),
    quantity: z.number().int().min(1),
    unitPriceCents: z.number().int().min(0),
  })).min(1),
});

export type InsertOrder = z.infer<typeof insertOrderSchema>;
