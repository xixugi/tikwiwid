import { timingSafeEqual } from "node:crypto"
import type { FastifyInstance } from "fastify"
import { z } from "zod"
import { obsActionSchema, obsName, type ObsAction } from "@tikwiwid/shared"
import type { ConnectorManager } from "../connectors/manager"
import { ObsConnector } from "../connectors/adapters/obs"
import { ObsTargetChanged, ObsTimeout } from "../connectors/obs-controls"

export function validApiKey(key: string | undefined, header: string | undefined) {
  if (!key?.trim()) return false
  const actual = Buffer.from(header ?? "")
  const expected = Buffer.from("Bearer " + key)
  return actual.length === expected.length && timingSafeEqual(actual, expected)
}

export async function registerObsControls(app: FastifyInstance, manager: ConnectorManager, key?: string) {
  const active = () => {
    const adapter = manager.getConnector("obs")
    return adapter instanceof ObsConnector ? adapter : undefined
  }
  let busy = false
  const execute = async (action: ObsAction) => {
    const controls = active()?.controls
    if (!key?.trim() || !controls || busy) return false
    busy = true
    try {
      await controls.execute(action)
      return true
    } finally {
      busy = false
    }
  }
  await app.register(
    async (routes) => {
      routes.addHook("onRequest", async (req, reply) => {
        reply.header("Cache-Control", "no-store")
        if (!key?.trim())
          return reply.code(503).send({
            code: "OBS_KEY_REQUIRED",
            error: "Tetapkan API_KEY di server dan mulai ulang backend.",
          })
        if (!validApiKey(key, req.headers.authorization))
          return reply.code(401).send({ code: "UNAUTHORIZED", error: "Kunci API tidak valid." })
        if (!active()?.controls)
          return reply.code(503).send({ code: "OBS_DISCONNECTED", error: "OBS belum terhubung." })
      })
      routes.setErrorHandler((error: Error & { statusCode?: number }, _req, reply) => {
        if (error instanceof ObsTargetChanged)
          return reply.code(409).send({
            code: "OBS_STALE",
            error: "Target OBS berubah atau tidak sesuai. Perbarui daftar.",
          })
        if (error instanceof ObsTimeout)
          return reply.code(504).send({
            code: "OBS_TIMEOUT",
            error: "OBS belum merespons. Periksa kondisi OBS sebelum mencoba lagi.",
          })
        if (error.statusCode && error.statusCode < 500)
          return reply.code(error.statusCode).send({ error: "Permintaan OBS tidak valid." })
        if (!active()?.controls)
          return reply.code(503).send({
            code: "OBS_DISCONNECTED",
            error: "Koneksi OBS terputus.",
          })
        return reply.code(502).send({
          code: "OBS_RPC_ERROR",
          error: "Permintaan ke OBS gagal. Periksa OBS dan perbarui daftar.",
        })
      })
      routes.get("/outputs", async () => active()!.controls!.outputs())
      routes.post("/outputs", { bodyLimit: 1024 }, async (req, reply) => {
        const request = z
          .strictObject({
            output: z.enum(["streaming", "recording"]),
            enabled: z.boolean(),
            confirmed: z.literal(true),
          })
          .safeParse(req.body)
        if (!request.success) return reply.code(400).send({ error: "Confirm the OBS output change" })
        if (busy) return reply.code(409).send({ error: "OBS is busy" })
        busy = true
        try {
          const { output, enabled } = request.data
          const state = await active()!.controls!.changeOutput(output, enabled)
          return reply.code(state[output] === enabled ? 200 : 202).send(state)
        } finally {
          busy = false
        }
      })
      routes.get("/scenes", async () => active()!.controls!.scenes())
      routes.get("/sources", async (req, reply) => {
        const query = z.strictObject({ sceneName: obsName }).safeParse(req.query)
        if (!query.success) return reply.code(400).send({ error: "Pilih scene." })
        return {
          sources: await active()!.controls!.sources(query.data.sceneName),
        }
      })
      routes.get("/filters", async (req, reply) => {
        const query = z.strictObject({ sourceName: obsName }).safeParse(req.query)
        if (!query.success) return reply.code(400).send({ error: "Pilih sumber." })
        return {
          filters: await active()!.controls!.filters(query.data.sourceName),
        }
      })
      routes.get("/hotkeys", async () => ({
        hotkeys: await active()!.controls!.hotkeys(),
      }))
      routes.post("/action", { bodyLimit: 32768 }, async (req, reply) => {
        const action = obsActionSchema.safeParse(req.body)
        if (!action.success)
          return reply.code(400).send({
            code: "OBS_INVALID_ACTION",
            error: "Aksi tidak valid atau konfirmasi hotkey belum diberikan.",
          })
        if (!(await execute(action.data)))
          return reply.code(409).send({ error: "Tunggu aksi OBS sebelumnya selesai." })
        return { success: true, type: action.data.type }
      })
    },
    { prefix: "/api/obs" },
  )
  return execute
}
