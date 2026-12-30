import { readWidget, registerWidgets } from "./api/widgets"
import { registerSettings } from "./api/settings"
import {registerRules} from "./api/rules"
import { registerObsControls } from "./api/obs"
import { registerConnections } from "./api/connections"
import fastifyCors from "@fastify/cors"
import Fastify from "fastify"
import { z } from "zod"
import { randomBytes } from "node:crypto"
import { appEventSchema, overlayPacketSchema } from "@tikwiwid/shared"
import { TypedEventBus } from "./core/event-bus"
import { createEventIngestor } from "./core/ingest-event"
import { WsHub } from "./core/ws-hub"
import { closeDatabase, getSetting, insertEvent, insertLiveEvent, listEvents, setSetting } from "./db"
import { initializeDatabase, getDatabaseStats, checkDatabaseHealth } from "./db/migrate"

// Import utilities baru
import { 
  initializeLogger, 
  getLogger,
  ValidationError,
  InternalError,
  createErrorResponse,
  handleZodError,
  requestIdPlugin
} from "./lib"

// Import config manager
import { initializeConfig, getSafeConfigForLogging, validateConfigForStartup } from "./lib/config"

import { registerWebhooks } from "./api/webhooks"

// Import connector manager
import { ConnectorManager } from "./connectors/manager"

// Initialize configuration
const config = initializeConfig()

// Initialize database
await initializeDatabase()

// Log configuration warnings
const warnings = validateConfigForStartup()
if (warnings.length > 0) {
  console.warn('⚠️  Configuration warnings:')
  warnings.forEach(warning => console.warn(`  - ${warning}`))
}

// Inisialisasi logger akan dilakukan setelah Fastify instance dibuat
let logger: ReturnType<typeof getLogger>;

const existingToken = getSetting("overlay_token")
const overlayToken = existingToken ?? config.overlayToken
if (!existingToken) setSetting("overlay_token", overlayToken)

const eventBus = new TypedEventBus()
const wsHub = new WsHub(() => getSetting("overlay_token"), readWidget, id => getSetting("signal_"+id) ?? undefined)

// Initialize ConnectorManager
const connectorManager = new ConnectorManager(eventBus, {
  // Raw adapter events require normalization before reaching the dashboard.
  forwardEvents: false,
  debugLogging: config.LOG_LEVEL === 'debug',
})

eventBus.subscribe(async (event) => {
  try {
    wsHub.broadcast("dashboard", event)
    wsHub.broadcast("overlay", event)
    logger?.info(`Event dipublikasikan: ${event.type} dari ${event.source}`, {
      eventId: event.id,
      eventType: event.type,
      source: event.source,
    })
  } catch (error) {
    logger?.error("Gagal mempublikasikan event ke WebSocket", error as Error, {
      eventId: event.id,
      eventType: event.type,
    })
  }
})
wsHub.onOverlayConnect(() => alertQueue.resume())

// Create Fastify instance dengan logger configuration
export const app = Fastify({
  logger: {
    level: config.LOG_LEVEL,
    transport: config.LOG_PRETTY ? undefined : undefined,
    serializers: {
      req(request) {
        return {
          method: request.method,
          url: request.url?.split("?")[0],
          version: request.headers['accept-version'] as string | undefined,
          hostname: request.hostname,
          remoteAddress: request.ip,
          remotePort: request.socket.remotePort,
        }
      },
      res(reply) {
        return {
          statusCode: reply.statusCode,
        }
      },
    },
  }
})

// Initialize logger utility
logger = initializeLogger(app.log)

// Register plugins
await app.register(fastifyCors, {
  origin: config.corsOrigins,
  credentials: true,
})

// Register request ID plugin
await app.register(requestIdPlugin)

// Add request/response logging hooks
app.addHook('onRequest', (request, reply, done) => {
  logger.logRequest(request as any)
  done()
})

app.addHook('onResponse', (request, reply, done) => {
  const responseTime = (reply as any).getResponseTime?.() || 0
  logger.logResponse(request as any, reply.statusCode, responseTime)
  done()
})

// Global error handler
app.setErrorHandler((error, request, reply) => {
  const requestId = (request as any).requestId;
  
  if (request.url.startsWith("/api/connections") || request.url.startsWith("/api/connectors")) {
    return reply.code((error as {statusCode?:number}).statusCode ?? 500).send({error:"Permintaan koneksi gagal."})
  }
  // Log error dengan context
  logger.error(`Request error: ${request.method} ${request.url.split("?")[0]}`, error as Error, {
    requestId,
    method: request.method,
    url: request.url?.split("?")[0],
    clientIp: request.ip,
  })

  // Handle Zod validation errors
  if ((error as any).validation) {
    const validationError = handleZodError(error)
    reply.code(validationError.statusCode).send(validationError.toJSON())
    return
  }

  // Handle custom AppError
  if ((error as any).statusCode && (error as any).code) {
    reply.code((error as any).statusCode).send(createErrorResponse(error as Error))
    return
  }

  // Handle Fastify errors
  if ((error as any).statusCode) {
    const appError = new InternalError((error as Error).message)
    reply.code((error as any).statusCode).send(appError.toJSON())
    return
  }

  // Default error handler
  const internalError = new InternalError()
  reply.code(500).send(internalError.toJSON())
})

// Health endpoint dengan informasi detail
app.get("/health", async () => {
  const dbStatus = await checkDatabaseHealth()
  const wsStatus = wsHub.getHealth()
  const subscribers = eventBus.getSubscriberCount()
  if (dbStatus.status !== "healthy") logger.warn("SQLite health check failed", {code: dbStatus.error})
  
  const status = dbStatus.status === 'healthy' && wsStatus.healthy && subscribers > 0 ? "healthy" : "degraded"
  
  return {
    status,
    timestamp: new Date().toISOString(),
    service: "tikwiwid-backend",
    version: "0.0.1",
    environment: config.NODE_ENV,
    services: {
      database: dbStatus,
      websocket: { ...wsStatus, status: wsStatus.healthy ? "running" : "degraded" },
      event_bus: { status: subscribers ? "running" : "degraded", subscribers },
    },
    system: {
      uptime_seconds: Math.floor(process.uptime()),
      memory_usage_mb: Math.round(process.memoryUsage().heapUsed / 1024 / 1024),
      node_version: process.version,
    },

  }
})

// Database statistics endpoint (development only)
app.get("/api/db/stats", async (request, reply) => {
  if (config.isProduction) {
    return reply.code(403).send({ error: "Forbidden in production" })
  }
  
  try {
    const stats = await getDatabaseStats()
    return { stats }
  } catch (error) {
    logger.error("Failed to get database stats", error as Error)
    const internalError = new InternalError("Gagal mengambil statistik database")
    return reply.code(500).send(internalError.toJSON())
  }
})

let lastAudience: { room: string; count: number } | undefined
const connectionStore = registerConnections(app, connectorManager, async ({ event, key, room }) => {
  // roomUser has no msgId. Store only changes to the current room's count.
  if (event.type === "viewer_count" && lastAudience?.room === room && lastAudience.count === event.count) return
  try {
    if (!insertLiveEvent(event, key)) return
    if (event.type === "viewer_count") lastAudience = { room, count: event.count }
    await connectorManager.publishStoredEvent(event)
  } catch {
    logger.warn("Gagal menyimpan atau meneruskan event TikTok", { eventId: event.id })
    throw new Error("TikTok event delivery failed")
  }
})

// Existing endpoints dengan error handling yang lebih baik
app.get("/api/events", async (request, reply) => {
  const query = z.object({ limit: z.coerce.number().int().min(1).max(500).default(50) }).safeParse(
    (request.query as Record<string, unknown>) ?? {},
  )
  
  if (!query.success) {
    const validationError = handleZodError(query.error)
    return reply.code(validationError.statusCode).send(validationError.toJSON())
  }
  
  try {
    const events = listEvents(query.data.limit)
    logger.info(`Mengambil ${events.length} events dari database`, {
      limit: query.data.limit,
      requestId: (request as any).requestId,
    })
    return { events }
  } catch (error) {
    logger.error("Gagal mengambil events dari database", error as Error, {
      limit: query.data.limit,
      requestId: (request as any).requestId,
    })
    const internalError = new InternalError("Gagal mengambil data events")
    return reply.code(500).send(internalError.toJSON())
  }
})

app.post("/api/events/publish", async (request, reply) => {
  const parsed = appEventSchema.safeParse(request.body)
  
  if (!parsed.success) {
    const validationError = handleZodError(parsed.error)
    return reply.code(validationError.statusCode).send(validationError.toJSON())
  }

  if (parsed.data.source !== "simulator") {
    return reply.code(400).send({ error: "Publikasi manual hanya untuk simulator." })
  }

  try {
    insertEvent(parsed.data)
    await eventBus.publish(parsed.data)
    
    logger.info(`Event berhasil dipublikasikan: ${parsed.data.type}`, {
      eventId: parsed.data.id,
      source: parsed.data.source,
      type: parsed.data.type,
      requestId: (request as any).requestId,
    })
    
    return reply.code(201).send({ 
      event: parsed.data,
      rulePreviews: rules.preview(parsed.data),
      message: "Event berhasil dipublikasikan"
    })
  } catch (error) {
    logger.error("Gagal mempublikasikan event", error as Error, {
      eventId: parsed.data.id,
      source: parsed.data.source,
      requestId: (request as any).requestId,
    })
    const internalError = new InternalError("Gagal mempublikasikan event")
    return reply.code(500).send(internalError.toJSON())
  }
})

function readJsonSetting(key: string): unknown[] {
  const value = getSetting(key)
  if (!value) return []
  try {
    const parsed = JSON.parse(value)
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

function registerJsonCollection(path: string, settingKey: string) {
  app.get(`/api/${path}`, async () => ({ [path]: readJsonSetting(settingKey) }))
  app.put(`/api/${path}`, async (request, reply) => {
    if (!Array.isArray(request.body)) {
      return reply.code(400).send({ error: `${path} harus berupa array` })
    }
    setSetting(settingKey, JSON.stringify(request.body))
    return { [path]: request.body }
  })
}

registerWidgets(app, wsHub, config.API_KEY)
registerSettings(app, config.API_KEY)
registerJsonCollection("sounds", "feature_sounds")
registerJsonCollection("saved-overlays", "feature_saved_overlays")
registerJsonCollection("media", "feature_media_library")

const executeObs=await registerObsControls(app, connectorManager, config.API_KEY)
const rules = registerRules(app, eventBus, wsHub, executeObs, config.API_KEY)

// WebSocket upgrade handler
app.server.on("upgrade", (request, socket, head) => {
  const requestId = randomBytes(8).toString('hex')
  
  logger.info("WebSocket upgrade request", {
    requestId,
    url: request.url?.split("?")[0],
    clientIp: request.socket.remoteAddress,
  })
  
  if (request.url?.startsWith("/ws")) {
    wsHub.handleUpgrade(request, socket, head)
  } else {
    logger.warn("WebSocket upgrade ditolak: URL tidak valid", {
      requestId,
      url: request.url?.split("?")[0],
    })
    socket.destroy()
  }
})

await registerWebhooks(app, connectionStore, eventBus)

// Release WebSocket clients before Fastify waits for HTTP shutdown.
app.addHook("preClose", async () => {
  rules.stop()
  wsHub.close()
  await connectorManager.shutdown()
})
app.addHook("onClose", async () => closeDatabase())

if (import.meta.main) {
  const shutdown = async (signal: string) => {
    logger.logShutdown(signal)
    const timeout = setTimeout(() => process.exit(1), 10000)
    try {
      await app.close()
    } finally {
      clearTimeout(timeout)
    }
  }
  for (const signal of ["SIGINT", "SIGTERM", "SIGQUIT"]) {
    process.once(signal, () => void shutdown(signal))
  }
  try {
    const address = await app.listen({ host: config.HOST, port: config.PORT })
    logger.logStartup(config.PORT, config.HOST)
    logger.info("Configuration loaded", getSafeConfigForLogging())
    console.log(`🚀 Server ready at ${address}`)
  } catch (error) {
    logger.fatal("Gagal memulai server", error as Error)
    process.exit(1)
  }
}
