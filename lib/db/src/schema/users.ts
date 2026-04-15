import { pgTable, text, serial, timestamp, boolean } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const usersTable = pgTable("users", {
  id: serial("id").primaryKey(),
  username: text("username").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  name: text("name").notNull(),
  role: text("role").notNull().default("limited"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
});

export const userPermissionsTable = pgTable("user_permissions", {
  id: serial("id").primaryKey(),
  userId: serial("user_id").references(() => usersTable.id, { onDelete: "cascade" }).notNull(),
  quickScan: boolean("quick_scan").notNull().default(true),
  cameraScan: boolean("camera_scan").notNull().default(true),
  manualMovement: boolean("manual_movement").notNull().default(true),
  productRegistration: boolean("product_registration").notNull().default(false),
  photoManagement: boolean("photo_management").notNull().default(false),
  skuLinking: boolean("sku_linking").notNull().default(false),
  csvExport: boolean("csv_export").notNull().default(true),
  qrPrinting: boolean("qr_printing").notNull().default(true),
  editProduct: boolean("edit_product").notNull().default(false),
  deleteProduct: boolean("delete_product").notNull().default(false),
  stockConsultation: boolean("stock_consultation").notNull().default(true),
  backups: boolean("backups").notNull().default(false),
  stockLookup: boolean("stock_lookup").notNull().default(true),
  mobileView: boolean("mobile_view").notNull().default(true),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
});

export const insertUserSchema = createInsertSchema(usersTable).omit({ id: true, createdAt: true, updatedAt: true });
export type InsertUser = z.infer<typeof insertUserSchema>;
export type User = typeof usersTable.$inferSelect;
export type UserPermissions = typeof userPermissionsTable.$inferSelect;
