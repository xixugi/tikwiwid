import { integer, sqliteTable, text, index } from "drizzle-orm/sqlite-core"
import { sql } from "drizzle-orm"

export const settings = sqliteTable("settings", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
})

export const eventsLog = sqliteTable("events_log", {
  id: text("id").primaryKey(),
  source: text("source").notNull(),
  type: text("type").notNull(),
  payload: text("payload").notNull(),
  timestamp: integer("timestamp", { mode: "timestamp_ms" }).notNull(),
  serviceTransactionId: text("service_transaction_id"), // For donation idempotency
}, (table) => ({
  timestampIdx: index("idx_events_log_timestamp").on(table.timestamp),
  sourceIdx: index("idx_events_log_source").on(table.source),
}))

// New tables untuk Phase 2+ features (defined but not created initially)
// These will be created via migrations in Phase 2+

// For Phase 1, we only have settings and eventsLog tables
// Phase 2+ connectors, rules, widgets akan ditambahkan via Drizzle migrations

export type Settings = typeof settings.$inferSelect
export type EventsLog = typeof eventsLog.$inferSelect
