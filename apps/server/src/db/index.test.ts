import { existsSync, mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { randomUUID } from "node:crypto"
import type { AppEvent } from "@tikwiwid/shared"

let tempDir = ""
let insertEvent: (event: AppEvent) => boolean
let listEvents: (limit?: number) => AppEvent[]
let closeDatabase: () => void

beforeAll(async () => {
  tempDir = mkdtempSync(join(tmpdir(), "tikwiwid-db-"))
  process.env.DATA_DIR = tempDir
  process.env.DATABASE_URL = join(tempDir, "custom.db")
  const { initializeConfig } = await import("../lib/config")
  initializeConfig()
  const { initializeDatabase } = await import("./migrate")
  await initializeDatabase()
  const db = await import("./index")
  insertEvent = db.insertEvent
  listEvents = db.listEvents
  closeDatabase = db.closeDatabase
})

afterAll(() => {
  closeDatabase()
  rmSync(tempDir, { recursive: true, force: true })
})

describe("event database", () => {
  it("membaca kembali event yang disimpan", () => {
    const event: AppEvent = {
      id: randomUUID(),
      source: "simulator",
      type: "chat",
      timestamp: Date.now(),
      message: "Pesan tersimpan",
    }

    insertEvent(event)
    expect(existsSync(join(tempDir, "custom.db"))).toBe(true)
    expect(existsSync(join(tempDir, "tikwiwid.db"))).toBe(false)

    expect(listEvents(50)).toContainEqual(event)
  })

  it("mengabaikan event dengan ID duplikat", () => {
    const event: AppEvent = {
      id: randomUUID(),
      source: "simulator",
      type: "chat",
      timestamp: Date.now(),
      message: "Sekali saja",
    }

    expect(insertEvent(event)).toBe(true)
    expect(insertEvent(event)).toBe(false)
    expect(listEvents(50).filter((item) => item.id === event.id)).toHaveLength(1)
  })
})
