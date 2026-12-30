import { describe, expect, it } from "vitest"
import { appendEvent, dashboardWebSocketUrl, parseEventPacket } from "./events"

const chatEvent = {
  id: "550e8400-e29b-41d4-a716-446655440000",
  source: "simulator",
  type: "chat",
  timestamp: 1700000000000,
  message: "Halo",
} as const

describe("parseEventPacket", () => {
  it("memvalidasi paket event dashboard", () => {
    expect(parseEventPacket(JSON.stringify({ type: "event", event: chatEvent }))).toEqual(chatEvent)
  })

  it("mengabaikan JSON rusak dan event tidak valid", () => {
    expect(parseEventPacket("{")).toBeNull()
    expect(parseEventPacket(JSON.stringify({ type: "event", event: { ...chatEvent, type: "unknown" } }))).toBeNull()
  })
})

describe("dashboardWebSocketUrl", () => {
  it("mengubah URL server menjadi endpoint dashboard WebSocket", () => {
    expect(dashboardWebSocketUrl("http://127.0.0.1:3000")).toBe(
      "ws://127.0.0.1:3000/ws?channel=dashboard",
    )
    expect(dashboardWebSocketUrl("https://stream.example/api/")).toBe(
      "wss://stream.example/api/ws?channel=dashboard",
    )
  })
})

describe("appendEvent", () => {
  it("mendeduplikasi dan membatasi feed pada 50 event", () => {
    const events = Array.from({ length: 50 }, (_, index) => ({
      ...chatEvent,
      id: `550e8400-e29b-41d4-a716-${String(index).padStart(12, "0")}`,
    }))

    const result = appendEvent(events, chatEvent)

    expect(result).toHaveLength(50)
    expect(result.at(-1)).toEqual(chatEvent)
    expect(result.filter((event) => event.id === chatEvent.id)).toHaveLength(1)
  })
})
