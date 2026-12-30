import type { AppEvent } from "@tikwiwid/shared"
import { appEventSchema } from "@tikwiwid/shared"
import type { FastifyInstance } from "fastify"

type IngestEvent = (event: AppEvent) => Promise<void>

export async function registerSimulatorRoutes(
  app: FastifyInstance,
  ingestEvent: IngestEvent,
): Promise<void> {
  app.post("/api/simulator/events", async (request, reply) => {
    const parsed = appEventSchema.safeParse(request.body)
    if (!parsed.success) {
      return reply.code(400).send({ error: "Payload simulator tidak valid" })
    }
    if (parsed.data.source !== "simulator") {
      return reply.code(400).send({ error: "Sumber event harus simulator" })
    }

    await ingestEvent(parsed.data)
    return reply.code(201).send({ event: parsed.data })
  })
}
