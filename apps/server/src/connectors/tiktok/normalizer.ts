import { createHash, randomUUID } from "node:crypto"
import { appEventSchema, type AppEvent } from "@tikwiwid/shared"
import { z } from "zod"

export type TikTokEventType =
  | "chat"
  | "gift"
  | "follow"
  | "share"
  | "member"
  | "like"
  | "roomUser"
  | "streamEnd"

const userSchema = z.object({
  id: z.union([z.string(), z.number()]).transform(String),
  displayId: z.string().optional(),
  nickname: z.string(),
  avatarThumb: z.object({ urlList: z.array(z.string()) }).optional(),
  avatarMedium: z.object({ urlList: z.array(z.string()) }).optional(),
  avatarLarge: z.object({ urlList: z.array(z.string()) }).optional(),
})

const commonSchema = z.object({
  msgId: z.string().min(1).optional(),
  createTime: z.union([z.string(), z.number()]).optional(),
})

function payloadWith<T extends z.ZodRawShape>(fields: T) {
  return z.object({
    common: commonSchema.optional(),
    ...fields,
  })
}

function eventId(type: TikTokEventType, messageId: string | undefined): string {
  if (!messageId) return randomUUID()
  const bytes = createHash("sha256").update(`tiktok:${type}:${messageId}`).digest().subarray(0, 16)
  bytes[6] = (bytes[6]! & 0x0f) | 0x50
  bytes[8] = (bytes[8]! & 0x3f) | 0x80
  const hex = bytes.toString("hex")
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
}

function eventBase(
  payload: { common?: { msgId?: string; createTime?: string | number } },
  type: TikTokEventType,
  now: number,
) {
  const parsedTime = Number(payload.common?.createTime)
  return {
    id: eventId(type, payload.common?.msgId),
    source: "tiktok" as const,
    timestamp: Number.isFinite(parsedTime) && parsedTime > 0 ? parsedTime : now,
  }
}

function normalizeUser(value: z.infer<typeof userSchema>) {
  return {
    id: value.id,
    username: value.displayId || value.nickname,
    nickname: value.nickname,
    avatarUrl:
      value.avatarThumb?.urlList[0] ??
      value.avatarMedium?.urlList[0] ??
      value.avatarLarge?.urlList[0],
  }
}

function parse<T extends z.ZodType>(schema: T, payload: unknown, eventType: string) {
  const result = schema.safeParse(payload)
  if (!result.success) {
    throw new Error(`Payload TikTok ${eventType} tidak valid`)
  }
  return result.data as z.infer<T>
}

export function normalizeTikTokEvent(
  type: TikTokEventType,
  payload: unknown,
  now = Date.now(),
): AppEvent | null {
  let event: AppEvent | null

  if (type === "chat") {
    const data = parse(payloadWith({ user: userSchema, content: z.string() }), payload, type)
    event = {
      ...eventBase(data, type, now),
      type: "chat",
      user: normalizeUser(data.user),
      message: data.content,
      raw: payload,
    }
  } else if (type === "gift") {
    const data = parse(
      payloadWith({
        user: userSchema,
        giftId: z.union([z.string(), z.number()]).transform(String),
        repeatCount: z.number().int().positive(),
        repeatEnd: z.number().int(),
        gift: z
          .object({
            name: z.string(),
            diamondCount: z.number().nonnegative(),
            type: z.number().int().optional(),
            icon: z.object({ urlList: z.array(z.string()) }).optional(),
            image: z.object({ urlList: z.array(z.string()) }).optional(),
          })
          .optional(),
        extendedGiftInfo: z
          .object({
            name: z.string().optional(),
            cost: z.number().nonnegative().optional(),
            diamondCount: z.number().nonnegative().optional(),
            image: z.object({ urlList: z.array(z.string()) }).optional(),
          })
          .optional(),
      }),
      payload,
      type,
    )

    if (data.gift?.type === 1 && data.repeatEnd !== 1) return null

    const giftName = data.gift?.name ?? data.extendedGiftInfo?.name ?? `Gift ${data.giftId}`
    event = {
      ...eventBase(data, type, now),
      type: "gift",
      user: normalizeUser(data.user),
      gift: {
        id: Number(data.giftId),
        name: giftName,
        diamondValue:
          data.gift?.diamondCount ??
          data.extendedGiftInfo?.diamondCount ??
          data.extendedGiftInfo?.cost ??
          0,
        imageUrl:
          data.gift?.icon?.urlList[0] ??
          data.gift?.image?.urlList[0] ??
          data.extendedGiftInfo?.image?.urlList[0],
      },
      count: data.repeatCount,
      raw: payload,
    }
  } else if (type === "member") {
    const data = parse(payloadWith({ user: userSchema }), payload, type)
    event = {
      ...eventBase(data, type, now),
      type: "join",
      user: normalizeUser(data.user),
      raw: payload,
    }
  } else if (type === "like") {
    const data = parse(
      payloadWith({ user: userSchema, count: z.number().int().positive() }),
      payload,
      type,
    )
    event = {
      ...eventBase(data, type, now),
      type: "like",
      user: normalizeUser(data.user),
      count: data.count,
      raw: payload,
    }
  } else if (type === "roomUser") {
    const data = parse(
      payloadWith({
        total: z.union([z.string(), z.number()]).transform(Number),
      }),
      payload,
      type,
    )
    event = {
      ...eventBase(data, type, now),
      type: "viewer_count",
      count: data.total,
      raw: payload,
    }
  } else if (type === "streamEnd") {
    event = {
      ...eventBase({}, type, now),
      type: "stream_status",
      status: "ended",
      raw: payload,
    }
  } else {
    const data = parse(payloadWith({ user: userSchema }), payload, type)
    event = {
      ...eventBase(data, type, now),
      type,
      user: normalizeUser(data.user),
      raw: payload,
    }
  }

  const valid = appEventSchema.safeParse(event)
  if (!valid.success) throw new Error(`Event TikTok ${type} gagal dinormalisasi`)
  return valid.data
}
