import fastifyCors from "@fastify/cors"
import Fastify from "fastify"
import { z } from "zod"
import { randomBytes } from "node:crypto"
import { appEventSchema } from "@tikwiwid/shared"
import { TypedEventBus } from "./core/event-bus"
import { WsHub } from "./core/ws-hub"
import { getSetting, insertEvent, listEvents, setSetting } from "./db"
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

// Import raw body plugin for webhook signature verification
import { webhookRawBodyPlugin } from "./lib/raw-body"

// Import config manager
import { initializeConfig, getConfig, getSafeConfigForLogging, validateConfigForStartup } from "./lib/config"

// Import webhook handlers
import {
  handleSaweriaWebhook,
  handleTrakteerWebhook,
  handleSociabuzzWebhook,
} from "./api/webhooks"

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
const wsHub = new WsHub(() => getSetting("overlay_token"))

// Initialize ConnectorManager
const connectorManager = new ConnectorManager(eventBus, {
  enableAutoReconnect: config.FEATURE_TIKTOK_CONNECTOR || config.FEATURE_OBS_INTEGRATION,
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

// Create Fastify instance dengan logger configuration
const app = Fastify({ 
  logger: {
    level: config.LOG_LEVEL,
    transport: config.LOG_PRETTY ? undefined : undefined,
    serializers: {
      req(request) {
        return {
          method: request.method,
          url: request.url,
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

// Register webhook raw body plugin for signature verification
await app.register(webhookRawBodyPlugin)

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
  
  // Log error dengan context
  logger.error(`Request error: ${request.method} ${request.url}`, error as Error, {
    requestId,
    method: request.method,
    url: request.url,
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
  const wsStatus = checkWebSocketHealth()
  
  const status = dbStatus.status === 'healthy' && wsStatus.healthy ? "healthy" : "degraded"
  
  return {
    status,
    timestamp: new Date().toISOString(),
    service: "tikwiwid-backend",
    version: "0.0.1",
    environment: config.NODE_ENV,
    services: {
      database: dbStatus,
      websocket: wsStatus,
      event_bus: { status: "running", subscribers: 0 }, // TODO: Get actual count
    },
    system: {
      uptime_seconds: Math.floor(process.uptime()),
      memory_usage_mb: Math.round(process.memoryUsage().heapUsed / 1024 / 1024),
      node_version: process.version,
    },
    config: config.isProduction ? undefined : getSafeConfigForLogging()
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

// Connector status endpoints
// GET /api/connectors - List all connectors with status
app.get("/api/connectors", async (request, reply) => {
  try {
    const status = connectorManager.getAggregatedStatus()
    const connectorsList = connectorManager.getConnectorIds().map((id) => ({
      id,
      status: connectorManager.getConnectorStatus(id),
    }))

    logger.info("Connector status retrieved", {
      totalConnectors: status.totalConnectors,
      activeConnectors: status.activeConnectors,
      requestId: (request as any).requestId,
    })

    return {
      connectors: connectorsList,
      aggregated: {
        totalConnectors: status.totalConnectors,
        activeConnectors: status.activeConnectors,
        totalEventsEmitted: status.eventMetrics.totalEventsEmitted,
        lastEventTimestamp: status.eventMetrics.lastEventTimestamp,
        uptime: status.uptime,
      },
    }
  } catch (error) {
    logger.error("Failed to get connector status", error as Error, {
      requestId: (request as any).requestId,
    })
    const internalError = new InternalError("Gagal mengambil status connector")
    return reply.code(500).send(internalError.toJSON())
  }
})

// GET /api/connectors/:type/status - Get specific connector status
app.get("/api/connectors/:type/status", async (request, reply) => {
  try {
    const { type } = request.params as { type: string }

    const status = connectorManager.getConnectorStatus(type)
    if (!status) {
      logger.warn("Connector not found", {
        connectorType: type,
        requestId: (request as any).requestId,
      })
      return reply.code(404).send({
        error: "Connector not found",
        type,
      })
    }

    logger.info("Connector status retrieved", {
      connectorType: type,
      connectionState: status.connectionState,
      requestId: (request as any).requestId,
    })

    return {
      type,
      status,
    }
  } catch (error) {
    logger.error("Failed to get connector status", error as Error, {
      requestId: (request as any).requestId,
    })
    const internalError = new InternalError("Gagal mengambil status connector")
    return reply.code(500).send(internalError.toJSON())
  }
})

// POST /api/connectors/:type/reconnect - Manual reconnect trigger
app.post("/api/connectors/:type/reconnect", async (request, reply) => {
  try {
    const { type } = request.params as { type: string }

    if (!connectorManager.hasConnector(type)) {
      logger.warn("Connector not found for reconnect", {
        connectorType: type,
        requestId: (request as any).requestId,
      })
      return reply.code(404).send({
        error: "Connector not found",
        type,
      })
    }

    logger.info("Reconnect triggered for connector", {
      connectorType: type,
      requestId: (request as any).requestId,
    })

    await connectorManager.reconnect(type)

    return {
      message: `Connector ${type} reconnected successfully`,
      type,
      status: connectorManager.getConnectorStatus(type),
    }
  } catch (error) {
    logger.error("Failed to reconnect connector", error as Error, {
      requestId: (request as any).requestId,
    })
    const internalError = new InternalError("Gagal melakukan reconnect connector")
    return reply.code(500).send(internalError.toJSON())
  }
})

// Helper functions untuk health check
async function checkDatabaseHealthLocal() {
  // Note: menggunakan checkDatabaseHealth() dari migrate.ts via import
  // Function ini berfungsi sebagai wrapper untuk consistency
  return await checkDatabaseHealth()
}

function checkWebSocketHealth() {
  // TODO: Implement WebSocket health check
  return {
    status: "running", // Placeholder
    healthy: true,
  }
}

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

// WebSocket upgrade handler
app.server.on("upgrade", (request, socket, head) => {
  const requestId = randomBytes(8).toString('hex')
  
  logger.info("WebSocket upgrade request", {
    requestId,
    url: request.url,
    clientIp: request.socket.remoteAddress,
  })
  
  if (request.url?.startsWith("/ws")) {
    wsHub.handleUpgrade(request, socket, head)
  } else {
    logger.warn("WebSocket upgrade ditolak: URL tidak valid", {
      requestId,
      url: request.url,
    })
    socket.destroy()
  }
})

// Webhook endpoints for donation services
app.post("/webhooks/donations/saweria", async (request: any, reply: any) => {
  await handleSaweriaWebhook(request, reply, config.SAWERIA_SECRET, {
    publish: async (event: any) => {
      insertEvent(event)
      await eventBus.publish(event)
    },
  })
})

app.post("/webhooks/donations/trakteer", async (request: any, reply: any) => {
  await handleTrakteerWebhook(request, reply, config.TRAKTEER_SECRET, {
    publish: async (event: any) => {
      insertEvent(event)
      await eventBus.publish(event)
    },
  })
})

app.post("/webhooks/donations/sociabuzz", async (request: any, reply: any) => {
  await handleSociabuzzWebhook(request, reply, config.SOCIABUZZ_SECRET, {
    publish: async (event: any) => {
      insertEvent(event)
      await eventBus.publish(event)
    },
  })
})

// Startup logging
app.ready((err) => {
  if (err) {
    logger.fatal("Gagal memulai server", err)
    process.exit(1)
  }
  
  logger.logStartup(config.PORT, config.HOST)
  logger.info('Configuration loaded', getSafeConfigForLogging())
})

// Graceful shutdown handling
const signals = ['SIGINT', 'SIGTERM', 'SIGQUIT']
signals.forEach((signal) => {
  process.on(signal, async () => {
    logger.logShutdown(signal)
    
    // Shutdown connectors first
    await connectorManager.shutdown()
    
    app.close(() => {
      logger.info("Server berhasil di-shutdown")
      process.exit(0)
    })
    
    // Force shutdown setelah 10 detik
    setTimeout(() => {
      logger.fatal("Force shutdown setelah timeout")
      process.exit(1)
    }, 10000)
  })
})

// Start server
try {
  const address = await app.listen({
    host: config.HOST,
    port: config.PORT,
  })
  
  console.log(`🚀 Server ready at ${address}`)
} catch (error) {
  logger.fatal("Gagal memulai server", error as Error)
  process.exit(1)
}
