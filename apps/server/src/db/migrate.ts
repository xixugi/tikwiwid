import Database from "better-sqlite3"
import { mkdirSync } from "node:fs"
import { dirname } from "node:path"
import { getTableConfig } from "drizzle-orm/sqlite-core"
import { drizzle } from "drizzle-orm/better-sqlite3"
import { getConfig } from "../lib/config"
import { tables } from "./schema"

const definitions = tables.map((table) => getTableConfig(table))
const optional = new Set([
  "settings.created_at",
  "settings.updated_at",
  "events_log.service_transaction_id",
  "events_log.processed",
  "events_log.created_at",
])

// Only the simple TEXT/INTEGER columns and column indexes in schema.ts are supported.
function ensureSchema(sqlite: Database.Database) {
  for (const { name, columns, indexes } of definitions) {
    const fields = columns.map((c) => {
      if (c.hasDefault && typeof c.default !== "number" && !c.primary)
        throw new Error("Unsupported default: " + c.name)
      return [
        c.name,
        c.getSQLType(),
        c.primary ? "PRIMARY KEY" : "",
        c.notNull ? "NOT NULL" : "",
        typeof c.default === "number" ? "DEFAULT " + c.default : "",
      ].join(" ")
    })
    sqlite.exec(`CREATE TABLE IF NOT EXISTS ${name} (${fields.join(",")})`)
    const existing = sqlite.pragma(`table_info(${name})`) as { name: string }[]
    columns.forEach((c, i) => {
      if (existing.some((field) => field.name === c.name)) return
      if (!optional.has(name + "." + c.name))
        throw new Error("Missing required column: " + name + "." + c.name)
      sqlite.exec(`ALTER TABLE ${name} ADD COLUMN ${fields[i]}`)
    })
    for (const { config } of indexes) {
      const keys = config.columns.map((column) => {
        if (!("name" in column)) throw new Error("Unsupported index expression")
        return column.name
      })
      sqlite.exec(
        `CREATE ${config.unique ? "UNIQUE" : ""} INDEX IF NOT EXISTS ${config.name} ON ${name}(${keys.join(",")})`,
      )
      const index = sqlite
        .prepare(
          'SELECT "unique" AS is_unique FROM pragma_index_list(?) WHERE name = ?',
        )
        .get(name, config.name) as { is_unique: number } | undefined
      const actual = sqlite
        .prepare("SELECT name FROM pragma_index_info(?) ORDER BY seqno")
        .pluck()
        .all(config.name)
      if (
        !index ||
        Boolean(index.is_unique) !== Boolean(config.unique) ||
        actual.length !== keys.length ||
        keys.some((key, i) => key !== actual[i])
      ) {
        throw new Error("Incompatible index: " + config.name)
      }
    }
  }
  sqlite.exec(`INSERT INTO drizzle_migrations(name, hash, executed_at)
    SELECT 'foundation_v1','foundation_v1',unixepoch()
    WHERE NOT EXISTS (SELECT 1 FROM drizzle_migrations WHERE name='foundation_v1')`)
}

export function verifySchema(sqlite: Database.Database) {
  for (const { name, columns } of definitions) {
    sqlite
      .prepare(
        `SELECT ${columns.map((c) => c.name).join(",")} FROM ${name} LIMIT 0`,
      )
      .all()
  }
}

export function openDatabase(path: string) {
  mkdirSync(dirname(path), { recursive: true })
  const sqlite = new Database(path)
  try {
    sqlite.pragma("busy_timeout = 5000")
    sqlite.pragma("foreign_keys = ON")
    if (sqlite.pragma("journal_mode = WAL", { simple: true }) !== "wal")
      throw new Error("SQLite WAL unavailable")
    sqlite
      .transaction(() => {
        ensureSchema(sqlite)
        verifySchema(sqlite)
      })
      .immediate()
    return sqlite
  } catch (error) {
    sqlite.close()
    throw error
  }
}

let connection: Database.Database | undefined
export let db: ReturnType<typeof drizzle>
export async function initializeDatabase(): Promise<void> {
  if (connection?.open) return
  connection = openDatabase(getConfig().databasePath)
  db = drizzle(connection)
}

export function closeDatabase() {
  connection?.close()
  connection = undefined
}

/**
 * Backup database
 */
export async function backupDatabase(): Promise<string> {
  const config = getConfig()
  const databasePath = config.databasePath
  const backupPath = `${databasePath}.backup-${Date.now()}`

  const fs = await import("node:fs")

  try {
    console.log("[DB] Creating database backup:", backupPath)

    const source = new Database(databasePath, { readonly: true })
    try {
      await source.backup(backupPath)
    } finally {
      source.close()
    }

    console.log("[DB] Database backup created successfully")

    return backupPath
  } catch (error) {
    console.error("[DB] Failed to create database backup:", error)
    throw error
  }
}

/**
 * Restore database from backup
 */
export async function restoreDatabase(backupPath: string): Promise<void> {
  const config = getConfig()
  const databasePath = config.databasePath

  const fs = await import("node:fs")

  if (!fs.existsSync(backupPath)) {
    throw new Error(`Backup file not found: ${backupPath}`)
  }

  try {
    console.log("[DB] Restoring database from backup:", backupPath)

    if (connection?.open) throw new Error("Close database before restore")
    const currentBackup = await backupDatabase()

    try {
      fs.copyFileSync(backupPath, databasePath)
      console.log("[DB] Database restored successfully")
    } catch (restoreError) {
      console.error("[DB] Restore failed, restoring original database")
      fs.copyFileSync(currentBackup, databasePath)
      throw restoreError
    }
  } catch (error) {
    console.error("[DB] Failed to restore database:", error)
    throw error
  }
}

/**
 * Get database statistics
 */
export async function getDatabaseStats(): Promise<Record<string, unknown>> {
  const config = getConfig()
  const databasePath = config.databasePath

  const sqlite = new Database(databasePath, { readonly: true })

  try {
    const tables = sqlite
      .prepare(
        `SELECT name FROM sqlite_master WHERE type='table' ORDER BY name`,
      )
      .all() as Array<{ name: string }>

    const stats: Record<string, unknown> = {
      path: databasePath,
      tables: [],
      totalSize: 0,
    }

    for (const { name } of tables) {
      const countResult = sqlite
        .prepare(`SELECT COUNT(*) as count FROM ${name}`)
        .get() as { count: number }

      ;(stats.tables as Array<Record<string, unknown>>).push({
        name,
        rowCount: countResult.count,
      })
    }

    return stats
  } finally {
    sqlite.close()
  }
}

export async function checkDatabaseHealth() {
  const start = Date.now()
  const sqlite = connection
  try {
    if (!sqlite?.open) throw new Error("closed")
    // Probe write availability without waiting behind a busy writer.
    sqlite.pragma("busy_timeout = 0")
    try {
      if (sqlite.pragma("journal_mode", { simple: true }) !== "wal")
        throw new Error("wal")
      sqlite.transaction(() => verifySchema(sqlite)).immediate()
    } finally {
      sqlite.pragma("busy_timeout = 5000")
    }
    return { status: "healthy", latency_ms: Date.now() - start }
  } catch (error) {
    const code =
      error instanceof Database.SqliteError ? error.code : "DB_UNAVAILABLE"
    return { status: "degraded", latency_ms: Date.now() - start, error: code }
  }
}
