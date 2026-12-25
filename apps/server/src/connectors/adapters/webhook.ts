import { createHmac, timingSafeEqual } from "node:crypto"
import type { IncomingHttpHeaders } from "node:http"
import { z } from "zod"

export interface DonationPayload {
  donorName: string
  amount: number
  currency: "IDR"
  message?: string
  timestamp: number
  serviceTransactionId: string
  source: "saweria" | "trakteer" | "sociabuzz" | "webhook"
}

export interface WebhookValidationResult {
  isValid: boolean
  error?: string
}

const id = z
  .string()
  .min(1)
  .max(200)
  .refine((s) => s === s.trim() && !/[\u0000-\u001f]/.test(s))
const name = z.string().trim().min(1).max(160)
const message = z.string().max(4096).nullish()
const amount = z.int().positive()
const timestamp = z.iso.datetime({ offset: true })
const currency = z.literal("IDR")
const saweria = z.object({
  version: id,
  id,
  amount_raw: amount,
  donator_name: z
    .string()
    .min(1)
    .max(160)
    .refine((s) => !!s.trim()),
  donator_email: z.string().max(320),
  created_at: timestamp,
  message,
  currency: currency.optional(),
})
const tip = z.object({
  type: z.literal("tip"),
  transaction_id: id,
  supporter_name: name,
  price: amount,
  quantity: z.int().positive(),
  created_at: timestamp,
  supporter_message: message,
  currency: currency.optional(),
})
const generic = z.strictObject({
  transaction_id: id,
  donor_name: name,
  amount,
  currency,
  message,
  created_at: timestamp.optional(),
})
const relaySaweria = z.strictObject({
  id,
  donor_name: name,
  amount,
  currency,
  message,
  created_at: timestamp,
})
const relayTrakteer = z.strictObject({
  transaction_id: id,
  supporter_id: id.optional(),
  supporter_name: name,
  amount,
  message,
  created_at: timestamp,
  currency: currency.optional(),
})
const relaySociabuzz = z.strictObject({
  transaction_id: id,
  supporter_name: name,
  amount,
  note: message,
  timestamp: z.int().positive().max(253402300799),
  currency: currency.optional(),
})

function equals(actual: unknown, expected: string) {
  if (typeof actual !== "string" || !expected) return false
  const a = Buffer.from(actual),
    b = Buffer.from(expected)
  return a.length === b.length && timingSafeEqual(a, b)
}
function hmac(secret: string, data: string | Buffer) {
  return createHmac("sha256", secret).update(data).digest("hex")
}
function donation(
  source: DonationPayload["source"],
  serviceTransactionId: string,
  donorName: string,
  amount: number,
  timestamp: number,
  message?: string | null,
): DonationPayload {
  return {
    source,
    serviceTransactionId,
    donorName,
    amount,
    timestamp,
    message: message ?? undefined,
    currency: "IDR",
  }
}

// Compatibility contracts for existing Tikwiwid HMAC relays only.
export abstract class WebhookAdapter {
  constructor(
    private serviceName: string,
    private secret: string,
  ) {}
  getServiceName() {
    return this.serviceName
  }
  validateSignature(
    body: string | Buffer,
    signature: string | null,
  ): WebhookValidationResult {
    if (!signature) return { isValid: false, error: "Missing signature" }
    return equals(signature, hmac(this.secret, body))
      ? { isValid: true }
      : { isValid: false, error: "Invalid signature" }
  }
  abstract parsePayload(body: unknown): DonationPayload | null
}
export class SaweriaWebhookAdapter extends WebhookAdapter {
  constructor(secret: string) {
    super("saweria", secret)
  }
  parsePayload(body: unknown) {
    const p = relaySaweria.safeParse(body).data
    return p
      ? donation(
          "saweria",
          p.id,
          p.donor_name,
          p.amount,
          Date.parse(p.created_at),
          p.message,
        )
      : null
  }
}
export class TrakteerWebhookAdapter extends WebhookAdapter {
  constructor(secret: string) {
    super("trakteer", secret)
  }
  parsePayload(body: unknown) {
    const p = relayTrakteer.safeParse(body).data
    return p
      ? donation(
          "trakteer",
          p.transaction_id,
          p.supporter_name,
          p.amount,
          Date.parse(p.created_at),
          p.message,
        )
      : null
  }
}
export class SociabuzzWebhookAdapter extends WebhookAdapter {
  constructor(secret: string) {
    super("sociabuzz", secret)
  }
  parsePayload(body: unknown) {
    const p = relaySociabuzz.safeParse(body).data
    return p
      ? donation(
          "sociabuzz",
          p.transaction_id,
          p.supporter_name,
          p.amount,
          p.timestamp * 1000,
          p.note,
        )
      : null
  }
}

export const providers = [
  "saweria",
  "trakteer",
  "sociabuzz",
  "generic",
] as const
export type Provider = (typeof providers)[number]

export function verifyDonation(
  provider: Provider,
  secret: string,
  headers: IncomingHttpHeaders,
  raw: Buffer,
): DonationPayload | 400 | 401 {
  let body: unknown
  try {
    body = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(raw))
  } catch {
    return 400
  }

  if (
    provider === "saweria" &&
    headers["saweria-callback-signature"] !== undefined
  ) {
    const p = saweria.safeParse(body).data
    if (!p) return 400
    const signed = [
      p.version,
      p.id,
      p.amount_raw,
      p.donator_name,
      p.donator_email,
    ].join("")
    if (!equals(headers["saweria-callback-signature"], hmac(secret, signed)))
      return 401
    return donation(
      "saweria",
      p.id,
      p.donator_name.trim(),
      p.amount_raw,
      Date.parse(p.created_at),
      p.message,
    )
  }
  if (
    provider === "generic" ||
    (provider === "trakteer" && headers["x-webhook-token"] !== undefined)
  ) {
    if (!equals(headers["x-webhook-token"], secret)) return 401
    if (provider === "generic") {
      const p = generic.safeParse(body).data
      return p
        ? donation(
            "webhook",
            p.transaction_id,
            p.donor_name,
            p.amount,
            p.created_at ? Date.parse(p.created_at) : Date.now(),
            p.message,
          )
        : 400
    }
    const p = tip.safeParse(body).data
    return p
      ? donation(
          "trakteer",
          p.transaction_id,
          p.supporter_name,
          p.price,
          Date.parse(p.created_at),
          p.supporter_message,
        )
      : 400
  }
  const adapter = new {
    saweria: SaweriaWebhookAdapter,
    trakteer: TrakteerWebhookAdapter,
    sociabuzz: SociabuzzWebhookAdapter,
  }[provider](secret)
  const signature = headers["x-" + provider + "-signature"]
  if (
    typeof signature !== "string" ||
    !adapter.validateSignature(raw, signature).isValid
  )
    return 401
  return adapter.parsePayload(body) ?? 400
}
