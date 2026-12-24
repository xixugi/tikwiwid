import type { AppEvent } from "@tikwiwid/shared"
import { randomUUID } from "node:crypto"
import { describe, expect, it } from "vitest"
import type { LiveSource, LiveSourceSignal } from "./live-source"
import { TikTokConnectionService } from "./tiktok-connection-service"

class FakeLiveSource implements LiveSource {
  connects: string[] = []
  disconnects = 0
  failNext = true
  eventHandler: ((event: AppEvent) => void | Promise<void>) | null = null
  statusHandler: ((status: LiveSourceSignal) => void) | null = null
  errorHandler: ((error: Error) => void) | null = null

  async connect(username: string): Promise<void> {
    this.connects.push(username)
    if (this.failNext) {
      this.failNext = false
      throw new Error("offline")
    }
  }

  async disconnect(): Promise<void> {
    this.disconnects += 1
  }

  onEvent(handler: (event: AppEvent) => void | Promise<void>): () => void {
    this.eventHandler = handler
    return () => {
      this.eventHandler = null
    }
  }

  onStatus(handler: (status: LiveSourceSignal) => void): () => void {
    this.statusHandler = handler
    return () => {
      this.statusHandler = null
    }
  }

  onError(handler: (error: Error) => void): () => void {
    this.errorHandler = handler
    return () => {
      this.errorHandler = null
    }
  }
}

describe("TikTokConnectionService", () => {
  it("mencoba kembali dengan exponential backoff", async () => {
    const source = new FakeLiveSource()
    const timers: Array<{ callback: () => void; delay: number; active: boolean }> = []
    const service = new TikTokConnectionService(source, {
      ingest: async () => undefined,
      now: () => 100,
      schedule: (callback, delay) => {
        const timer = { callback, delay, active: true }
        timers.push(timer)
        return setTimeout(() => undefined, 0)
      },
      cancelSchedule: () => undefined,
    })

    await service.connect("creator")
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(service.status()).toMatchObject({ state: "reconnecting", nextRetryAt: 1100 })
    expect(timers[0]?.delay).toBe(1000)

    timers[0]?.callback()
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(service.status()).toMatchObject({ state: "connected", error: null })
  })

  it("membatalkan retry setelah disconnect manual", async () => {
    const source = new FakeLiveSource()
    let scheduled: (() => void) | undefined
    let cancelled = false
    const service = new TikTokConnectionService(source, {
      ingest: async () => undefined,
      schedule: (callback) => {
        scheduled = callback
        return 1 as unknown as ReturnType<typeof setTimeout>
      },
      cancelSchedule: () => {
        cancelled = true
      },
    })

    await service.connect("creator")
    await new Promise((resolve) => setTimeout(resolve, 0))
    await service.disconnect()
    scheduled?.()

    expect(cancelled).toBe(true)
    expect(service.status().state).toBe("disconnected")
    expect(source.connects).toEqual(["creator"])
  })

  it("meneruskan event source ke ingestor", async () => {
    const source = new FakeLiveSource()
    const received: AppEvent[] = []
    source.failNext = false
    new TikTokConnectionService(source, {
      ingest: async (event) => {
        received.push(event)
      },
    })
    const event: AppEvent = {
      id: randomUUID(),
      source: "tiktok",
      type: "chat",
      timestamp: Date.now(),
      message: "Halo",
    }

    await source.eventHandler?.(event)

    expect(received).toEqual([event])
  })

  it("mengembalikan username tersimpan tanpa auto-connect", () => {
    const service = new TikTokConnectionService(new FakeLiveSource(), {
      ingest: async () => undefined,
      initialUsername: "creator",
    })

    expect(service.status()).toMatchObject({
      state: "disconnected",
      username: "creator",
    })
  })

  it("tidak retry setelah stream berakhir", async () => {
    const source = new FakeLiveSource()
    source.failNext = false
    let scheduled = false
    const service = new TikTokConnectionService(source, {
      ingest: async () => undefined,
      schedule: (callback) => {
        scheduled = true
        callback()
        return setTimeout(() => undefined, 0)
      },
    })

    await service.connect("creator")
    await new Promise((resolve) => setTimeout(resolve, 0))
    source.statusHandler?.({ type: "stream_ended" })

    expect(service.status()).toMatchObject({
      state: "disconnected",
      error: "Live TikTok telah berakhir",
      nextRetryAt: null,
    })
    expect(scheduled).toBe(false)
  })
})
