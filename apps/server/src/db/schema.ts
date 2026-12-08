import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core"

export const settings = sqliteTable("settings", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
})

export const eventsLog = sqliteTable("events_log", {
  id: text("id").primaryKey(),
  source: text("source").notNull(),
  type: text("type").notNull(),
  payload: text("payload").notNull(),
  timestamp: integer("timestamp").notNull(),
})
