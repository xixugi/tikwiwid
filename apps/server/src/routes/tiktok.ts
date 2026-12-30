import type { FastifyInstance } from "fastify"
import { z } from "zod"
import type { LiveSourceStatus } from "../connectors/tiktok/live-source"

type ConnectionService = {
  connect(username: string): Promise<LiveSourceStatus>
  disconnect(): Promise<LiveSourceStatus>
  status(): LiveSourceStatus
}

type SaveSetting = (key: string, value: string) => void

const usernameSchema = z
  .string()
  .trim()
  .transform((value) => value.replace(/^@/, ""))
  .pipe(z.string().regex(/^[A-Za-z0-9._]{1,30}$/))

export async function registerTikTokRoutes(
  app: FastifyInstance,
  service: ConnectionService,
  saveSetting: SaveSetting,
): Promise<void> {
  app.get("/api/connections/tiktok", async () => ({ status: service.status() }))

  app.post("/api/connections/tiktok/connect", async (request, reply) => {
    const body = z.object({ username: usernameSchema }).safeParse(request.body)
    if (!body.success) {
      return reply.code(400).send({ error: "Username TikTok tidak valid" })
    }

    const username = body.data.username
    saveSetting("tiktok_username", username)
    const status = await service.connect(username)
    return reply.send({ status })
  })

  app.post("/api/connections/tiktok/disconnect", async () => ({
    status: await service.disconnect(),
  }))
}
