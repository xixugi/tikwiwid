import { createHash } from "node:crypto"
import type { FastifyInstance } from "fastify"
import { z } from "zod"
import {
  appEventSchema,
  ruleSchema,
  rulesSchema,
  isObsAction,
  type AppEvent,
  type ObsAction,
  type Rule,
} from "@tikwiwid/shared"
import type { TypedEventBus } from "../core/event-bus"
import type { WsHub } from "../core/ws-hub"
import { RuleEngine, previewRule } from "../rules/engine"
import { loadRules, saveRules } from "../db/rules"
import { validApiKey } from "./obs"

const testSchema = z.strictObject({ rule: ruleSchema, event: appEventSchema })
const obsRules = (rules: Rule[]) =>
  JSON.stringify(rules.filter((r) => r.actions.some(isObsAction)))
const version = (rules: Rule[]) =>
  '"' + createHash("sha256").update(JSON.stringify(rules)).digest("hex") + '"'

export function registerRules(
  app: FastifyInstance,
  bus: TypedEventBus,
  hub: WsHub,
  executeObs: (action: ObsAction) => Promise<boolean>,
  key?: string,
) {
  let current = loadRules()
  const engine = new RuleEngine(async (action, rule) => {
    if (action.type === "alert" || action.type === "chime") {
      hub.sendOverlayAction(action)
      return
    }
    try {
      if (!(await executeObs(action))) throw new Error("OBS unavailable")
    } catch {
      app.log.warn(
        { ruleId: rule.id },
        "Aksi OBS gagal, sisa aksi aturan dihentikan",
      )
      throw new Error("Rule action failed")
    }
  })
  engine.replace(current)
  const unsubscribe = bus.subscribe((event) => engine.accept(event))
  app.get("/api/rules", async (_, reply) => {
    reply.header("ETag", version(current)).header("Cache-Control", "no-store")
    return { rules: current, status: engine.status }
  })
  app.put("/api/rules", async (req, reply) => {
    const result = rulesSchema.safeParse(req.body)
    if (!result.success)
      return reply
        .code(400)
        .send({ error: "Periksa ID, kondisi, aksi dan batas waktu aturan." })
    if (req.headers["if-match"] && req.headers["if-match"] !== version(current))
      return reply
        .code(409)
        .send({ error: "Daftar aturan berubah. Muat ulang sebelum menyimpan." })
    if (
      obsRules(result.data) !== obsRules(current) &&
      !validApiKey(key, req.headers.authorization)
    ) {
      return reply
        .code(key?.trim() ? 401 : 503)
        .send({
          error: key?.trim()
            ? "Kunci API diperlukan untuk mengubah aturan OBS."
            : "Tetapkan API_KEY server untuk aturan OBS.",
        })
    }
    saveRules(result.data)
    current = result.data
    engine.replace(current)
    reply.header("ETag", version(current))
    return { rules: current, status: engine.status }
  })
  app.post("/api/rules/test", async (req, reply) => {
    const input = testSchema.safeParse(req.body)
    if (!input.success || input.data.event.source !== "simulator")
      return reply
        .code(400)
        .send({ error: "Gunakan aturan dan event simulator yang valid." })
    return { dryRun: true, ...previewRule(input.data.rule, input.data.event) }
  })
  return {
    stop() {
      unsubscribe()
      engine.stop()
    },
    preview(event: AppEvent) {
      return current
        .filter((r) => r.enabled)
        .sort((a, b) => b.priority - a.priority)
        .flatMap((rule) => {
          const result = previewRule(rule, event)
          return result.matched
            ? [{ name: rule.name, actions: result.actions }]
            : []
        })
    },
  }
}
