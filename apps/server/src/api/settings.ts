import type { FastifyInstance } from "fastify"
import { z } from "zod"
import { getSetting, setSetting } from "../db"
import { validApiKey } from "./obs"

const settingsSchema = z.record(z.string().min(1).max(80), z.unknown())

export function registerSettings(app: FastifyInstance, key?: string) {
  function current() {
    const raw = getSetting("application_settings")
    return raw == null ? {} : settingsSchema.parse(JSON.parse(raw))
  }
  app.route({
    method: ["GET", "PUT", "PATCH"],
    url: "/api/settings",
    handler(req, reply) {
      reply.header("Cache-Control", "no-store")
      if (key?.trim() && !validApiKey(key, req.headers.authorization))
        return reply.code(401).send({ error: "API key required" })
      let stored
      try {
        stored = current()
      } catch {
        return reply.code(500).send({ error: "Stored settings need recovery" })
      }
      if (req.method === "GET") return { settings: stored }
      const parsed = settingsSchema.safeParse(req.body)
      if (!parsed.success) return reply.code(400).send({ error: "Invalid settings payload" })
      const settings = req.method === "PATCH" ? { ...stored, ...parsed.data } : parsed.data
      setSetting("application_settings", JSON.stringify(settings))
      return { settings }
    },
  })
}
