import { randomUUID } from "node:crypto"
import { afterEach, describe, expect, it, vi } from "vitest"
import type { AppEvent, OverlayAlertCommand } from "@tikwiwid/shared"
import { AlertQueue, toOverlayAlert } from "./alert-queue"

function event(type: AppEvent["type"]): AppEvent {
  const base = {
    id: randomUUID(),
    source: "simulator" as const,
    timestamp: 1700000000000,
  }

  switch (type) {
    case "chat":
      return { ...base, type, message: "Halo" }
    case "gift":
      return {
        ...base,
        type,
        gift: { id: 1, name: "Rose", diamondValue: 1 },
        count: 1,
      }
    case "donation":
      return { ...base, type, amount: 10000, currency: "IDR", donorName: "Donatur" }
    case "viewer_count":
      return { ...base, type, count: 10 }
    case "like":
      return { ...base, type, count: 1 }
    case "stream_status":
      return { ...base, type, status: "live" }
    default:
      return { ...base, type }
  }
}

describe("toOverlayAlert", () => {
  it.each(["chat", "gift", "follow", "share", "join", "donation"] as const)(
    "membuat alert untuk event %s",
    (type) => {
      const source = event(type)
      expect(toOverlayAlert(source)).toEqual({
        type: "alert",
        id: source.id,
        event: source,
        durationMs: 5000,
      })
    },
  )

  it.each(["viewer_count", "like", "stream_status"] as const)(
    "mengabaikan event %s",
    (type) => {
      expect(toOverlayAlert(event(type))).toBeNull()
    },
  )
})

describe("AlertQueue", () => {
  afterEach(() => vi.useRealTimers())

  it("mengirim alert berurutan dengan jeda 300 ms", () => {
    vi.useFakeTimers()
    const delivered: OverlayAlertCommand[] = []
    const queue = new AlertQueue((command) => {
      delivered.push(command)
      return 1
    })

    queue.enqueue(event("chat"))
    queue.enqueue(event("gift"))

    expect(delivered).toHaveLength(1)
    vi.advanceTimersByTime(5299)
    expect(delivered).toHaveLength(1)
    vi.advanceTimersByTime(1)
    expect(delivered).toHaveLength(2)
  })

  it("menahan alert sampai ada klien overlay", () => {
    const delivered: OverlayAlertCommand[] = []
    let clients = 0
    const queue = new AlertQueue((command) => {
      if (clients > 0) delivered.push(command)
      return clients
    })

    queue.enqueue(event("follow"))
    queue.enqueue(event("share"))
    expect(queue.length).toBe(2)
    expect(delivered).toEqual([])

    clients = 1
    queue.resume()
    expect(delivered).toHaveLength(1)
  })

  it("tidak mengirim ulang alert aktif saat resume dipanggil", () => {
    vi.useFakeTimers()
    const delivered: OverlayAlertCommand[] = []
    const queue = new AlertQueue((command) => {
      delivered.push(command)
      return 1
    })

    queue.enqueue(event("join"))
    queue.resume()
    queue.resume()

    expect(delivered).toHaveLength(1)
  })
})
