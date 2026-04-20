import { pgTable, serial, integer, text, timestamp, date, doublePrecision } from "drizzle-orm/pg-core";
import { usersTable } from "./users";

export const companyConfigTable = pgTable("company_config", {
  id: serial("id").primaryKey(),
  totpSecret: text("totp_secret").notNull(),
  lat: doublePrecision("lat"),
  lng: doublePrecision("lng"),
  radiusMeters: integer("radius_meters").notNull().default(200),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const companySessionsTable = pgTable("company_sessions", {
  id: serial("id").primaryKey(),
  date: date("date").notNull(),
  openedBy: integer("opened_by").references(() => usersTable.id),
  openedAt: timestamp("opened_at", { withTimezone: true }).notNull().defaultNow(),
  closedAt: timestamp("closed_at", { withTimezone: true }),
  totpSecret: text("totp_secret").notNull(),
  lat: doublePrecision("lat"),
  lng: doublePrecision("lng"),
  radiusMeters: integer("radius_meters").notNull().default(200),
});

export const timeRecordsTable = pgTable("time_records", {
  id: serial("id").primaryKey(),
  userId: integer("user_id").notNull().references(() => usersTable.id),
  sessionId: integer("session_id").references(() => companySessionsTable.id),
  type: text("type").notNull(),
  recordedAt: timestamp("recorded_at", { withTimezone: true }).notNull().defaultNow(),
  lat: doublePrecision("lat"),
  lng: doublePrecision("lng"),
  status: text("status").notNull().default("ok"),
  notes: text("notes"),
});

export type CompanySession = typeof companySessionsTable.$inferSelect;
export type TimeRecord = typeof timeRecordsTable.$inferSelect;
