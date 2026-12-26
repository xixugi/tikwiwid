import fastifyCors from "@fastify/cors"
import Fastify from "fastify"
import { z } from "zod"
import { randomBytes } from "node:crypto"
import { appEventSchema, overlayPacketSchema } from "@tikwiwid/shared"
import { TypedEventBus } from "./core/event-bus"
import { createEventIngestor } from "./core/ingest-event"
import { WsHub } from "./core/ws-hub"
import { AlertQueue } from "./overlay/alert-queue"
import { TikTokConnectionService } from "./connectors/tiktok/tiktok-connection-service"
import { TikTokLiveSource } from "./connectors/tiktok/tiktok-live-source"
import { getSetting, insertEvent, listEvents, setSetting } from "./db"
import { registerSimulatorRoutes } from "./routes/simulator"
import { registerTikTokRoutes } from "./routes/tiktok"

const envSchema = z.object({
  HOST: z.string().default("127.0.0.1"),
  PORT: z.coerce.number().int().positive().default(3000),
})

const env = envSchema.parse({
  HOST: process.env.HOST,
  PORT: process.env.PORT,
})

const existingToken = getSetting("overlay_token")
const overlayToken = existingToken ?? randomBytes(24).toString("hex")
if (!existingToken) setSetting("overlay_token", overlayToken)

const eventBus = new TypedEventBus()
const ingestEvent = createEventIngestor(insertEvent, (event) => eventBus.publish(event))
const wsHub = new WsHub(() => getSetting("overlay_token"))
const alertQueue = new AlertQueue((command) =>
  wsHub.broadcastPacket(
    "overlay",
    overlayPacketSchema.parse({ type: "overlay.alert", command }),
  ),
)
const tiktokConnections = new TikTokConnectionService(new TikTokLiveSource(), {
  ingest: ingestEvent,
  initialUsername: getSetting("tiktok_username"),
})

eventBus.subscribe(async (event) => {
  wsHub.broadcast("dashboard", event)
  alertQueue.enqueue(event)
})
wsHub.onOverlayConnect(() => alertQueue.resume())

const app = Fastify({ logger: true })

await app.register(fastifyCors, {
  origin: ["http://127.0.0.1:5173", "http://127.0.0.1:5174"],
})

app.get("/health", async () => ({
  ok: true,
  service: "stream-toolkit",
}))

app.get("/api/events", async (request, reply) => {
  const query = z.object({ limit: z.coerce.number().int().min(1).max(500).default(50) }).safeParse(
    (request.query as Record<string, unknown>) ?? {},
  )
  if (!query.success) {
    return reply.code(400).send({ error: "Parameter limit tidak valid" })
  }
  return { events: listEvents(query.data.limit) }
})

app.post("/api/events/publish", async (request, reply) => {
  const parsed = appEventSchema.safeParse(request.body)
  if (!parsed.success) {
    return reply.code(400).send({
      error: "Payload event tidak valid",
      issues: parsed.error.issues,
    })
  }

  await ingestEvent(parsed.data)
  return reply.code(201).send({ event: parsed.data })
})

await registerTikTokRoutes(app, tiktokConnections, setSetting)
await registerSimulatorRoutes(app, ingestEvent)

app.server.on("upgrade", (request, socket, head) => {
  if (request.url?.startsWith("/ws")) {
    wsHub.handleUpgrade(request, socket, head)
  } else {
    socket.destroy()
  }
})

const address = await app.listen({
  host: env.HOST,
  port: env.PORT,
})

console.log(`Server ready at ${address}`)
