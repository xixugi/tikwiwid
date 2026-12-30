import { randomUUID } from "node:crypto"
import { describe, expect, it } from "vitest"
import { appEventSchema, overlayPacketSchema } from "@tikwiwid/shared"

describe("appEventSchema", () => {
  it("menerima event chat valid", () => {
    const result = appEventSchema.safeParse({
      id: randomUUID(),
      source: "simulator",
      type: "chat",
      timestamp: 1700000000000,
      message: "Halo",
    })
    expect(result.success).toBe(true)
  })

  it("menolak message yang bukan string", () => {
    const result = appEventSchema.safeParse({
      id: randomUUID(),
      source: "simulator",
      type: "chat",
      timestamp: 1700000000000,
      message: 123,
    })
    expect(result.success).toBe(false)
  })

  it.each([
    ["like", { count: 3 }],
    ["follow", {}],
    ["share", {}],
    ["join", {}],
    ["stream_status", { status: "ended" }],
  ] as const)("menerima event %s valid", (type, fields) => {
    const result = appEventSchema.safeParse({
      id: randomUUID(),
      source: "simulator",
      type,
      timestamp: 1700000000000,
      ...fields,
    })

    expect(result.success).toBe(true)
  })

  it("menolak status stream yang tidak dikenal", () => {
    const result = appEventSchema.safeParse({
      id: randomUUID(),
      source: "simulator",
      type: "stream_status",
      timestamp: 1700000000000,
      status: "offline",
    })

    expect(result.success).toBe(false)
  })

  it("menerima packet alert overlay valid", () => {
    const event = {
      id: randomUUID(),
      source: "simulator",
      type: "chat",
      timestamp: 1700000000000,
      message: "Halo",
    }

    const result = overlayPacketSchema.safeParse({
      type: "overlay.alert",
      command: {
        type: "alert",
        id: randomUUID(),
        event,
        durationMs: 5000,
      },
    })

    expect(result.success).toBe(true)
  })

  it.each([
    ["durasi negatif", { durationMs: -1 }],
    ["event rusak", { event: { type: "chat" } }],
    ["tipe command tidak dikenal", { type: "sound" }],
  ])("menolak packet overlay dengan %s", (_label, fields) => {
    const result = overlayPacketSchema.safeParse({
      type: "overlay.alert",
      command: {
        type: "alert",
        id: randomUUID(),
        event: {
          id: randomUUID(),
          source: "simulator",
          type: "chat",
          timestamp: 1700000000000,
          message: "Halo",
        },
        durationMs: 5000,
        ...fields,
      },
    })

    expect(result.success).toBe(false)
  })
})
