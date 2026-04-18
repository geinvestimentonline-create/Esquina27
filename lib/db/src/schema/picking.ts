import { pgTable, text, serial, timestamp, integer } from "drizzle-orm/pg-core";
import { usersTable } from "./users";

export const pickingLogsTable = pgTable("picking_logs", {
  id: serial("id").primaryKey(),
  userId: integer("user_id").references(() => usersTable.id, { onDelete: "cascade" }).notNull(),
  quantity: integer("quantity").notNull().default(1),
  note: text("note"),
  loggedByUserId: integer("logged_by_user_id").references(() => usersTable.id).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export type PickingLog = typeof pickingLogsTable.$inferSelect;
