import fastifyCors from "@fastify/cors"
import Fastify from "fastify"
import { z } from "zod"
import { randomBytes } from "node:crypto"
import { appEventSchema } from "@tikwiwid/shared"
import { TypedEventBus } from "./core/event-bus"
import { WsHub } from "./core/ws-hub"
import { getSetting, insertEvent, listEvents, setSetting } from "./db"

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
const wsHub = new WsHub(() => getSetting("overlay_token"))

eventBus.subscribe(async (event) => {
  wsHub.broadcast("dashboard", event)
  wsHub.broadcast("overlay", event)
})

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

  insertEvent(parsed.data)
  await eventBus.publish(parsed.data)
  return reply.code(201).send({ event: parsed.data })
})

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
