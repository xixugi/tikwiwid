import { useRawJson } from "../lib/raw-body"
import { randomUUID } from "node:crypto"
import type { FastifyInstance } from "fastify"
import { donationEventSchema } from "@tikwiwid/shared"
import { providers, verifyDonation } from "../connectors/adapters/webhook"
import type { ConnectionStore } from "../db/connections"
import { storeDonation } from "../db"
import type { TypedEventBus } from "../core/event-bus"

export async function registerWebhooks(
  app: FastifyInstance,
  store: ConnectionStore,
  bus: TypedEventBus,
) {
  await app.register(async (routes) => {
    useRawJson(routes)
    routes.setErrorHandler(
      (error: Error & { statusCode?: number }, _req, reply) => {
        const code = error.statusCode ?? 500
        if (code >= 500) routes.log.error("Donation webhook processing failed")
        return reply.code(code).send({ error: "Webhook tidak dapat diproses." })
      },
    )
    for (const provider of providers) {
      routes.post<{ Body: Buffer }>(
        "/webhooks/donations/" + provider,
        { bodyLimit: 65536 },
        async (req, reply) => {
          if (!Buffer.isBuffer(req.body))
            return reply.code(415).send({ error: "Gunakan application/json." })
          const secret = store.secret(provider)
          if (!secret)
            return reply
              .code(503)
              .send({ error: "Webhook belum dikonfigurasi." })
          const result = verifyDonation(provider, secret, req.headers, req.body)
          if (typeof result === "number")
            return reply
              .code(result)
              .send({
                error:
                  result === 401
                    ? "Autentikasi gagal."
                    : "Payload tidak valid.",
              })
          const { serviceTransactionId, ...fields } = result
          const event = donationEventSchema.parse({
            ...fields,
            type: "donation",
            id: randomUUID(),
          })
          const stored = storeDonation(event, serviceTransactionId)
          if (!stored.duplicate) await bus.publish(event)
          return {
            success: true,
            ...stored,
            message: stored.duplicate
              ? "Webhook already processed (idempotent)"
              : "Webhook processed",
          }
        },
      )
    }
  })
}
