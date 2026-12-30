import { snapshot } from "./signal"
import { randomUUID } from "node:crypto"
import type { FastifyInstance } from "fastify"
import { desc, eq } from "drizzle-orm"
import { z } from "zod"
import {
  defaultWidgetConfig,
  widgetKinds,
  widgetKindSchema,
  widgetConfigSchema,
  type WidgetConfig,
  type WidgetKind,
} from "@tikwiwid/shared"
import { db, getSetting, setSetting } from "../db"
import { widgets as widgetsTable } from "../db/schema"
import type { WsHub } from "../core/ws-hub"
import { validApiKey } from "./obs"

const widgetInstanceCreateSchema = z.object({
  id: z.string().min(1).max(80).optional(),
  kind: widgetKindSchema,
  name: z.string().trim().min(1).max(80),
  config: widgetConfigSchema.optional(),
})

const widgetInstanceUpdateSchema = z.object({
  name: z.string().trim().min(1).max(80).optional(),
  config: widgetConfigSchema.optional(),
})

export interface WidgetInstanceRecord {
  id: string
  kind: WidgetKind
  name: string
  config: WidgetConfig
  createdAt: number
  updatedAt: number
}

function parseWidgetInstance(row: typeof widgetsTable.$inferSelect): WidgetInstanceRecord | null {
  try {
    const raw = typeof row.payload === "string" ? JSON.parse(row.payload) : row.payload
    const kind = widgetKindSchema.safeParse(raw?.kind)
    const name = z.string().min(1).max(80).safeParse(raw?.name)
    const config = widgetConfigSchema.safeParse(raw?.config ?? defaultWidgetConfig)
    if (!kind.success || !name.success || !config.success) return null
    return {
      id: row.id,
      kind: kind.data,
      name: name.data,
      config: config.data,
      createdAt: row.createdAt instanceof Date ? row.createdAt.getTime() : Number(row.createdAt),
      updatedAt: row.updatedAt instanceof Date ? row.updatedAt.getTime() : Number(row.updatedAt),
    }
  } catch {
    return null
  }
}

export function listWidgetInstances(): WidgetInstanceRecord[] {
  const rows = db.select().from(widgetsTable).orderBy(desc(widgetsTable.updatedAt)).all()
  const stored = rows
    .map(parseWidgetInstance)
    .filter((item): item is WidgetInstanceRecord => item !== null)
  if (stored.length > 0) return stored
  const now = Date.now()
  return widgetKinds.map((kind) => ({
    id: kind,
    kind,
    name: kind.replace(/-/g, " "),
    config: readWidget(kind),
    createdAt: now,
    updatedAt: now,
  }))
}

export function getWidgetInstance(id: string): WidgetInstanceRecord | null {
  const row = db.select().from(widgetsTable).where(eq(widgetsTable.id, id)).get()
  if (!row) return null
  return parseWidgetInstance(row)
}

export function readWidget(kind: WidgetKind) {
  try {
    return widgetConfigSchema.parse(
      JSON.parse(getSetting("widget_" + kind) ?? "null"),
    )
  } catch {
    return defaultWidgetConfig
  }
}

export function registerWidgets(
  app: FastifyInstance,
  hub: WsHub,
  key?: string,
) {
  app.get("/api/widgets", async (_, reply) => {
    reply.header("Cache-Control", "no-store")
    const widgets = Object.fromEntries(
      widgetKinds.map((kind) => [kind, readWidget(kind)]),
    )
    return {
      widgets,
      requiresKey: !!key?.trim(),
    }
  })
  app.get("/api/widget-instances", async (_, reply) => {
    reply.header("Cache-Control", "no-store")
    return { instances: listWidgetInstances() }
  })
  app.get<{ Params: { id: string } }>(
    "/api/widget-instances/:id",
    async (req, reply) => {
      reply.header("Cache-Control", "no-store")
      const instance = getWidgetInstance(req.params.id)
      if (!instance)
        return reply.code(404).send({ error: "Widget instance tidak ditemukan." })
      return { instance }
    },
  )
  app.register(async (routes) => {
    routes.addHook("onRequest", async (req, reply) => {
      if (
        key?.trim()
          ? !validApiKey(key, req.headers.authorization)
          : !["127.0.0.1", "::1", "::ffff:127.0.0.1"].includes(req.ip) ||
            req.headers["x-tikwiwid"] !== "dashboard"
      ) {
        return reply
          .code(401)
          .send({ error: "Periksa API_KEY atau akses dashboard lokal." })
      }
      reply.header("Cache-Control", "no-store")
    })
    routes.post("/api/signal/publish", async (req, reply) => {
      const result = snapshot.safeParse(req.body)
      if (!result.success) return reply.code(400).send({error:"Invalid composition"})
      const id = randomUUID()
      setSetting("signal_" + id, JSON.stringify(result.data))
      return {id, token:getSetting("overlay_token")}
    })
    routes.post("/api/widgets/source", async () => ({
      token: getSetting("overlay_token"),
    }))
    routes.post("/api/widget-instances", async (req, reply) => {
      const parsed = widgetInstanceCreateSchema.safeParse(req.body)
      if (!parsed.success)
        return reply
          .code(400)
          .send({ error: "Data widget instance tidak valid." })
      const now = new Date()
      const id = parsed.data.id ?? `wi_${randomUUID().slice(0, 8)}`
      const config = parsed.data.config ?? readWidget(parsed.data.kind)
      const payload = {
        kind: parsed.data.kind,
        name: parsed.data.name,
        config,
      }
      db.insert(widgetsTable)
        .values({
          id,
          payload: JSON.stringify(payload),
          createdAt: now,
          updatedAt: now,
        })
        .onConflictDoUpdate({
          target: widgetsTable.id,
          set: { payload: JSON.stringify(payload), updatedAt: now },
        })
        .run()
      return reply.code(201).send({
        instance: {
          id,
          ...payload,
          createdAt: now.getTime(),
          updatedAt: now.getTime(),
        },
      })
    })
    routes.put<{ Params: { id: string } }>(
      "/api/widget-instances/:id",
      async (req, reply) => {
        const existing = getWidgetInstance(req.params.id)
        if (!existing)
          return reply
            .code(404)
            .send({ error: "Widget instance tidak ditemukan." })
        const parsed = widgetInstanceUpdateSchema.safeParse(req.body)
        if (!parsed.success)
          return reply
            .code(400)
            .send({ error: "Perubahan widget instance tidak valid." })
        const now = new Date()
        const payload = {
          kind: existing.kind,
          name: parsed.data.name ?? existing.name,
          config: parsed.data.config ?? existing.config,
        }
        db.update(widgetsTable)
          .set({ payload: JSON.stringify(payload), updatedAt: now })
          .where(eq(widgetsTable.id, existing.id))
          .run()
        return {
          instance: {
            id: existing.id,
            ...payload,
            createdAt: existing.createdAt,
            updatedAt: now.getTime(),
          },
        }
      },
    )
    routes.delete<{ Params: { id: string } }>(
      "/api/widget-instances/:id",
      async (req, reply) => {
        const existing = getWidgetInstance(req.params.id)
        if (!existing)
          return reply
            .code(404)
            .send({ error: "Widget instance tidak ditemukan." })
        db.delete(widgetsTable).where(eq(widgetsTable.id, existing.id)).run()
        return { deleted: true, id: existing.id }
      },
    )
    routes.put<{ Params: { kind: string } }>(
      "/api/widgets/:kind",
      async (req, reply) => {
        const kind = widgetKindSchema.safeParse(req.params.kind)
        const config = widgetConfigSchema.safeParse(req.body)
        if (!kind.success || !config.success)
          return reply
            .code(400)
            .send({ error: "Widget atau konfigurasi tidak valid." })
        setSetting("widget_" + kind.data, JSON.stringify(config.data))
        hub.pushConfig(kind.data)
        return { config: config.data }
      },
    )
  })
}
