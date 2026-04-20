import { pgTable, serial, text, integer, timestamp } from "drizzle-orm/pg-core";
import { productVariationsTable } from "./products";

export const kitsTable = pgTable("kits", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  kitSku: text("kit_sku").notNull().unique(),
  photoUrl: text("photo_url"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const kitItemsTable = pgTable("kit_items", {
  id: serial("id").primaryKey(),
  kitId: integer("kit_id").notNull().references(() => kitsTable.id, { onDelete: "cascade" }),
  variationId: integer("variation_id").notNull().references(() => productVariationsTable.id, { onDelete: "cascade" }),
  quantity: integer("quantity").notNull().default(1),
});
