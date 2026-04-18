import { pgTable, text, serial, timestamp, integer, boolean } from "drizzle-orm/pg-core";
import { usersTable } from "./users";

export const teamTasksTable = pgTable("team_tasks", {
  id: serial("id").primaryKey(),
  fromUserId: integer("from_user_id").references(() => usersTable.id, { onDelete: "cascade" }).notNull(),
  toUserId: integer("to_user_id").references(() => usersTable.id, { onDelete: "cascade" }),
  message: text("message").notNull(),
  priority: text("priority").notNull().default("normal"),
  completed: boolean("completed").notNull().default(false),
  completedAt: timestamp("completed_at", { withTimezone: true }),
  completedByUserId: integer("completed_by_user_id").references(() => usersTable.id, { onDelete: "set null" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export type TeamTask = typeof teamTasksTable.$inferSelect;
