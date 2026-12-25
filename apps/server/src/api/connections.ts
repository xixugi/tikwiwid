import { lastDonationAt } from "../db"
import type { LiveMessage } from "../connectors/tiktok-normalize"
import type { FastifyInstance } from "fastify"
import {
  connectionSchemas,
  serviceSchema,
  services,
  type Service,
  type ConnectionView,
} from "@tikwiwid/shared"
import { ConnectionStore } from "../db/connections"
import type { ConnectorManager } from "../connectors/manager"
import { ObsConnector } from "../connectors/adapters/obs"
import { TikTokConnector } from "../connectors/adapters/tiktok"
import { getConfig } from "../lib/config"

export function registerConnections(
  app: FastifyInstance,
  manager: ConnectorManager,
  onLive: (message: LiveMessage) => Promise<void>,
) {
  const store = new ConnectionStore(getConfig())
  app.addHook("onRequest", async (req, reply) => {
    if (
      !["POST", "PUT"].includes(req.method) ||
      !/^\/api\/(connections|connectors)\//.test(req.url)
    )
      return
    const origin = req.headers.origin
    if (
      origin &&
      !getConfig().corsOrigins.includes(origin) &&
      origin !== req.protocol + "://" + req.host
    ) {
      return reply.code(403).send({ error: "Origin tidak diizinkan." })
    }
  })
  const pending = new Set<Service>()
  const failed = new Set<Service>()
  function view(id: Service): ConnectionView {
    const settings = store.read(id)
    const { username, host, port } = settings
    const live = id === "obs" || id === "tiktok"
    const snapshot = manager.getConnectorStatus(id)
    const state = snapshot?.connectionState
    try {
      const hasSecret = Boolean(store.secret(id, settings))
      return {
        id,
        reason: snapshot?.reason,
        lastDonationAt: live
          ? undefined
          : lastDonationAt(id === "generic" ? "webhook" : id),
        username,
        host,
        port,
        hasSecret,
        state: failed.has(id)
          ? "error"
          : live
            ? !state || state === "idle"
              ? "disconnected"
              : state
            : hasSecret
              ? "configured"
              : "unconfigured",
      }
    } catch {
      return { id, username, host, port, hasSecret: false, state: "error" }
    }
  }
  const status = (id: Service) => {
    const { state, reason } = view(id)
    return { connectionState: state, reason }
  }
  const liveIds = ["tiktok", "obs"] as const
  app.get("/api/connections", async (_, reply) => {
    reply.header("Cache-Control", "no-store")
    return { connections: services.map(view) }
  })
  app.get("/api/connectors", async () => {
    const connectors = liveIds.map((id) => ({ id, status: status(id) }))
    const { eventMetrics, uptime } = manager.getAggregatedStatus()
    return {
      connectors,
      aggregated: {
        totalConnectors: connectors.length,
        activeConnectors: connectors.filter(
          (c) => c.status.connectionState === "connected",
        ).length,
        totalEventsEmitted: eventMetrics.totalEventsEmitted,
        lastEventTimestamp: eventMetrics.lastEventTimestamp,
        uptime,
      },
    }
  })
  app.get("/api/obs/status", async () => {
    const adapter = manager.getConnector("obs")
    const info = adapter instanceof ObsConnector && adapter.controls ? adapter.getObsStatus() : undefined
    return { status: { ...status("obs"), activeScene: info?.activeScene, obsVersion: info?.obsVersion, controlsConfigured: Boolean(getConfig().API_KEY?.trim()), streaming: null, recording: null, statsAvailable: false } }
  })
  app.get<{ Params: { type: string } }>(
    "/api/connectors/:type/status",
    async (req, reply) => {
      const { type } = req.params
      if (type !== "obs" && type !== "tiktok")
        return reply.code(404).send({ error: "Konektor tidak ditemukan" })
      return { type, status: status(type) }
    },
  )
  app.put<{ Params: { id: string } }>(
    "/api/connections/:id",
    async (req, reply) => {
      const parsed = serviceSchema.safeParse(req.params.id)
      if (!parsed.success)
        return reply.code(404).send({ error: "Layanan tidak ditemukan" })
      const id = parsed.data
      if (
        pending.has(id) ||
        ["connected", "reconnecting", "connecting"].includes(view(id).state)
      )
        return reply
          .code(409)
          .send({ error: "Putuskan koneksi sebelum menyimpan." })
      try {
        if (!store.save(id, req.body))
          return reply.code(400).send({ error: "Konfigurasi tidak valid." })
        if (id === "tiktok") await manager.release(id)
        failed.delete(id)
        return view(id)
      } catch {
        return reply
          .code(500)
          .send({ error: "Periksa database dan kunci enkripsi server." })
      }
    },
  )
  app.post<{ Params: { type: string; action: string } }>(
    "/api/connectors/:type/:action",
    async (req, reply) => {
      const { type, action } = req.params
      if (
        (type !== "obs" && type !== "tiktok") ||
        !["connect", "disconnect", "reconnect"].includes(action)
      )
        return reply.code(404).send({ error: "Aksi tidak ditemukan" })
      if (
        pending.has(type) ||
        (action === "connect" && view(type).state === "connected")
      )
        return reply.code(409).send({ error: "Koneksi sedang aktif." })
      pending.add(type)
      try {
        await manager.release(type)
        failed.delete(type)
        if (action !== "disconnect") {
          const { username, host, port } = store.read(type)
          if (
            !connectionSchemas[type].safeParse(
              type === "obs" ? { host, port } : { username },
            ).success
          )
            return reply
              .code(400)
              .send({ error: "Lengkapi konfigurasi terlebih dahulu." })
          const adapter =
            type === "obs"
              ? new ObsConnector({
                  host: host!,
                  port: port!,
                  password: store.secret(type),
                  enableAutoReconnect: false,
                })
              : new TikTokConnector({
                  uniqueId: username!,
                  onLive,
                  enableAutoReconnect: true,
                })
          manager.registerConnector(type, adapter)
          let timer: ReturnType<typeof setTimeout> | undefined
          try {
            await Promise.race([
              adapter.connect(),
              new Promise<never>((_, reject) => {
                timer = setTimeout(() => reject(new Error("timeout")), 15000)
              }),
            ])
          } finally {
            clearTimeout(timer)
          }
          if (
            type === "tiktok" &&
            adapter.getStatus().connectionState !== "connected"
          ) {
            const reason = adapter.getStatus().reason
            return reply.code(502).send({
              status: status(type),
              error:
                reason === "offline"
                  ? "Akun mungkin sedang tidak LIVE."
                  : reason === "ended"
                    ? "LIVE telah berakhir."
                    : "Koneksi TikTok gagal. Periksa username dan jaringan.",
            })
          }
          if (adapter.getStatus().connectionState !== "connected")
            throw new Error("offline")
        }
        return { type, status: status(type) }
      } catch {
        failed.add(type)
        await manager.release(type).catch(() => undefined)
        return reply
          .code(502)
          .send({ error: "Koneksi gagal. Periksa layanan dan konfigurasi." })
      } finally {
        pending.delete(type)
      }
    },
  )
  return store
}
