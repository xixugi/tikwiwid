import Database from "better-sqlite3"
import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, beforeEach, expect, it } from "vitest"
import { openDatabase } from "./migrate"

let dir: string
let path: string
let sql: Database.Database
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "foundation-"))
  path = join(dir, "custom.db")
})
afterEach(() => {
  if (sql?.open) sql.close()
  rmSync(dir, { recursive: true, force: true })
})

it("creates the core tables in a new directory", () => {
  sql = openDatabase(join(dir, "nested", "test.db"))
  expect(sql.prepare("SELECT * FROM settings").all()).toEqual([])
  expect(sql.prepare("SELECT * FROM events_log").all()).toEqual([])
})

it("preserves legacy data and records each migration once across restarts", () => {
  sql = new Database(path)
  sql.exec(`
    CREATE TABLE settings(key TEXT PRIMARY KEY, value TEXT NOT NULL);
    INSERT INTO settings VALUES ('feature_rules', '[1]');
    CREATE TABLE events_log(id TEXT PRIMARY KEY, source TEXT, type TEXT, payload TEXT, timestamp INTEGER);
    INSERT INTO events_log VALUES ('e','simulator','chat','{}',123);
  `)
  sql.close()
  for (let i = 0; i < 2; i++) {
    sql = openDatabase(path)
    expect(sql.prepare("SELECT value FROM settings").pluck().get()).toBe("[1]")
    expect(
      sql
        .prepare(
          "SELECT payload, service_transaction_id, processed, created_at FROM events_log",
        )
        .get(),
    ).toEqual({
      payload: "{}",
      service_transaction_id: null,
      processed: 0,
      created_at: null,
    })
    expect(
      sql
        .prepare(
          "SELECT count(*) FROM drizzle_migrations WHERE name='foundation_v1'",
        )
        .pluck()
        .get(),
    ).toBe(1)
    sql.close()
  }
})

it("indexes each subsystem by update time", () => {
  sql = openDatabase(path)
  for (const name of [
    "connections",
    "rules",
    "widgets",
    "sounds",
    "stats_session",
    "goals",
  ]) {
    expect(
      sql
        .prepare(`SELECT id, payload, created_at, updated_at FROM ${name}`)
        .all(),
    ).toEqual([])
    expect(sql.pragma(`index_info(idx_${name}_updated_at)`)).toMatchObject([
      { name: "updated_at" },
    ])
  }
})

it("rolls back migration when legacy donations conflict", () => {
  sql = new Database(path)
  sql.exec(`CREATE TABLE events_log(id TEXT PRIMARY KEY, source TEXT, type TEXT, payload TEXT, timestamp INTEGER, service_transaction_id TEXT);
    INSERT INTO events_log VALUES ('a','x','donation','{}',1,'same'), ('b','x','donation','{}',2,'same');`)
  sql.close()
  expect(() => openDatabase(path)).toThrow(/UNIQUE/)
  sql = new Database(path)
  expect(sql.prepare("SELECT count(*) FROM events_log").pluck().get()).toBe(2)
  expect(
    sql.prepare("SELECT name FROM sqlite_master WHERE name='settings'").get(),
  ).toBeUndefined()
})

it("rejects a conflicting non-unique donation index", () => {
  sql = openDatabase(path)
  sql.exec(`DROP INDEX idx_events_log_unique_donation;
    CREATE INDEX idx_events_log_unique_donation ON events_log(source, service_transaction_id);`)
  sql.close()
  expect(() => openDatabase(path)).toThrow(/idx_events_log_unique_donation/)
})
