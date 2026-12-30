import { randomUUID } from "node:crypto"
import type { AppEvent } from "@tikwiwid/shared"
import { describe, expect, it } from "vitest"
import { createEventIngestor } from "./ingest-event"

describe("createEventIngestor", () => {
  it("menyimpan event sebelum memublikasikannya", async () => {
    const calls: string[] = []
    const ingest = createEventIngestor(
      () => {
        calls.push("insert")
        return true
      },
      async () => {
        calls.push("publish")
      },
    )
    const event: AppEvent = {
      id: randomUUID(),
      source: "simulator",
      type: "chat",
      timestamp: Date.now(),
      message: "Halo",
    }

    await ingest(event)

    expect(calls).toEqual(["insert", "publish"])
  })

  it("tidak mempublish jika penyimpanan gagal", async () => {
    let published = false
    const ingest = createEventIngestor(
      () => {
        throw new Error("database penuh")
      },
      async () => {
        published = true
      },
    )

    await expect(
      ingest({
        id: randomUUID(),
        source: "simulator",
        type: "chat",
        timestamp: Date.now(),
        message: "Halo",
      }),
    ).rejects.toThrow("database penuh")
    expect(published).toBe(false)
  })

  it("tidak mempublish event yang sudah pernah disimpan", async () => {
    let published = false
    const ingest = createEventIngestor(
      () => false,
      async () => {
        published = true
      },
    )

    await ingest({
      id: randomUUID(),
      source: "simulator",
      type: "chat",
      timestamp: Date.now(),
      message: "Duplikat",
    })

    expect(published).toBe(false)
  })
})
