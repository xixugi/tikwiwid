import Database from "better-sqlite3"
import { desc, eq } from "drizzle-orm"
import { drizzle } from "drizzle-orm/better-sqlite3"
import { mkdirSync } from "node:fs"
import { dirname, resolve } from "node:path"
import type { AppEvent } from "@tikwiwid/shared"
import { eventsLog, settings } from "./schema"

const databasePath = resolve(process.env.DATA_DIR ?? "data", "tikwiwid.db")
mkdirSync(dirname(databasePath), { recursive: true })

const sqlite = new Database(databasePath)
sqlite.pragma("journal_mode = WAL")
sqlite.exec(`
  CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY NOT NULL,
    value TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS events_log (
    id TEXT PRIMARY KEY NOT NULL,
    source TEXT NOT NULL,
    type TEXT NOT NULL,
    payload TEXT NOT NULL,
    timestamp INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_events_log_timestamp ON events_log(timestamp DESC);
`)

export const db = drizzle(sqlite)

export function insertEvent(event: AppEvent): boolean {
  const result = db.insert(eventsLog).values({
    id: event.id,
    source: event.source,
    type: event.type,
    payload: JSON.stringify(event),
    timestamp: event.timestamp,
  }).onConflictDoNothing().run()
  return result.changes > 0
}

export function listEvents(limit = 50): AppEvent[] {
  const safeLimit = Math.min(Math.max(limit, 1), 500)
  const rows = db.select().from(eventsLog).orderBy(desc(eventsLog.timestamp)).limit(safeLimit).all()
  return rows.map((row) => JSON.parse(row.payload) as AppEvent).reverse()
}

export function getSetting(key: string): string | undefined {
  return db.select().from(settings).where(eq(settings.key, key)).get()?.value
}

export function setSetting(key: string, value: string): void {
  db.insert(settings).values({ key, value })
    .onConflictDoUpdate({ target: settings.key, set: { value } })
    .run()
}

export function closeDatabase(): void {
  sqlite.close()
}
