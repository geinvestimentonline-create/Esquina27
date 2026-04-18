import { pgTable, text, serial, timestamp, boolean } from "drizzle-orm/pg-core";

export const leadsTable = pgTable("leads", {
  id: serial("id").primaryKey(),
  nome: text("nome").notNull(),
  categoria: text("categoria").notNull(),
  endereco: text("endereco").notNull().default(""),
  telefone: text("telefone"),
  website: text("website"),
  temApp: boolean("tem_app").notNull().default(false),
  placeId: text("place_id").unique(),
  status: text("status").notNull().default("a_contatar"),
  notas: text("notas"),
  lat: text("lat"),
  lng: text("lng"),
  rating: text("rating"),
  criadoEm: timestamp("criado_em", { withTimezone: true }).notNull().defaultNow(),
  atualizadoEm: timestamp("atualizado_em", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
});

export type Lead = typeof leadsTable.$inferSelect;
export type NewLead = typeof leadsTable.$inferInsert;
