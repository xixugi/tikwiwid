import type { FastifyInstance } from "fastify"
import { z } from "zod"
import { getSetting, setSetting } from "../db"
import { validApiKey } from "./obs"

const settingsSchema = z.record(z.string().min(1).max(80), z.unknown())

export function registerSettings(app: FastifyInstance, key?: string) {
  app.get("/api/settings", async (req, reply) => {
    if (key?.trim() && !validApiKey(key, req.headers.authorization))
      return reply.code(401).send({ error: "API key required" })
    const raw = getSetting("application_settings")
    let stored: unknown = {}
    if (raw) {
      try {
        stored = JSON.parse(raw)
      } catch {
        stored = {}
      }
    }
    const parsed = settingsSchema.safeParse(stored)
    return { settings: parsed.success ? parsed.data : {} }
  })

  app.put("/api/settings", async (req, reply) => {
    if (key?.trim() && !validApiKey(key, req.headers.authorization))
      return reply.code(401).send({ error: "API key required" })
    const parsed = settingsSchema.safeParse(req.body)
    if (!parsed.success)
      return reply.code(400).send({ error: "Invalid settings payload" })
    setSetting("application_settings", JSON.stringify(parsed.data))
    return { settings: parsed.data }
  })
}
