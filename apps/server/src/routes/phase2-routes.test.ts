import { randomUUID } from "node:crypto"
import Fastify from "fastify"
import type { AppEvent } from "@tikwiwid/shared"
import { afterEach, describe, expect, it } from "vitest"
import type { LiveSourceStatus } from "../connectors/tiktok/live-source"
import { registerSimulatorRoutes } from "./simulator"
import { registerTikTokRoutes } from "./tiktok"

const apps: ReturnType<typeof Fastify>[] = []

afterEach(async () => {
  await Promise.all(apps.splice(0).map((app) => app.close()))
})

function appWithRoutes() {
  const app = Fastify()
  apps.push(app)
  const saved: string[] = []
  let connected = ""
  const status: LiveSourceStatus = {
    state: "connecting",
    username: "creator",
    error: null,
    nextRetryAt: null,
    connectedAt: null,
  }
  const service = {
    connect: async (username: string) => {
      connected = username
      return { ...status, username }
    },
    disconnect: async () => ({ ...status, state: "disconnected" as const }),
    status: () => status,
  }
  const events: AppEvent[] = []
  void registerTikTokRoutes(app, service, (_key, value) => saved.push(value))
  void registerSimulatorRoutes(app, async (event) => {
    events.push(event)
  })
  return { app, saved, events, getConnected: () => connected }
}

describe("phase 2 routes", () => {
  it("menerima username TikTok valid dan menyimpan tanpa @", async () => {
    const { app, saved, getConnected } = appWithRoutes()

    const response = await app.inject({
      method: "POST",
      url: "/api/connections/tiktok/connect",
      payload: { username: "@creator.id" },
    })

    expect(response.statusCode).toBe(200)
    expect(getConnected()).toBe("creator.id")
    expect(saved).toEqual(["creator.id"])
  })

  it.each(["", "nama dengan spasi", "https://tiktok.com/@creator"])(
    "menolak username TikTok tidak valid: %s",
    async (username) => {
      const { app } = appWithRoutes()
      const response = await app.inject({
        method: "POST",
        url: "/api/connections/tiktok/connect",
        payload: { username },
      })
      expect(response.statusCode).toBe(400)
    },
  )

  it("menerima event simulator melalui ingestor", async () => {
    const { app, events } = appWithRoutes()
    const event: AppEvent = {
      id: randomUUID(),
      source: "simulator",
      type: "chat",
      timestamp: Date.now(),
      message: "Halo",
    }

    const response = await app.inject({
      method: "POST",
      url: "/api/simulator/events",
      payload: event,
    })

    expect(response.statusCode).toBe(201)
    expect(events).toEqual([event])
  })

  it("menolak source selain simulator", async () => {
    const { app } = appWithRoutes()
    const response = await app.inject({
      method: "POST",
      url: "/api/simulator/events",
      payload: {
        id: randomUUID(),
        source: "tiktok",
        type: "chat",
        timestamp: Date.now(),
        message: "Halo",
      },
    })
    expect(response.statusCode).toBe(400)
  })
})
