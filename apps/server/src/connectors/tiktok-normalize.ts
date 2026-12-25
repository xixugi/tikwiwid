import { randomUUID } from "node:crypto"
import { z } from "zod"
import { appEventSchema, type AppEvent } from "@tikwiwid/shared"

const text = z.string().trim().min(1)
const sender = z.object({
  msgId: text.max(128).refine((value) => value !== "0"),
  userId: text.max(128),
  uniqueId: text.max(128),
  nickname: text.max(256).optional(),
})
const chat = sender.extend({ comment: text.max(4096) })
const gift = sender.extend({
  giftId: z.int().positive(),
  giftName: text.max(256),
  giftType: z.int().nonnegative().optional(),
  gift: z.object({ gift_type: z.int().nonnegative().optional() }).optional(),
  repeatCount: z.int().positive(),
  repeatEnd: z.boolean().optional(),
  groupId: text.max(128).optional(),
  diamondCount: z.int().nonnegative(),
})
const audience = z.object({ viewerCount: z.int().nonnegative() })
export type LiveMessage = { event: AppEvent; key?: string; room: string }
export type LiveKind = "chat" | "gift" | "roomUser"

export function normalizeTikTok(
  kind: LiveKind,
  raw: unknown,
  room: string,
): LiveMessage | null {
  const base = {
    id: randomUUID(),
    timestamp: Date.now(),
    source: "tiktok" as const,
  }
  if (kind === "roomUser") {
    const result = audience.safeParse(raw)
    if (!result.success) return null
    return {
      room,
      event: appEventSchema.parse({
        ...base,
        type: "viewer_count",
        count: result.data.viewerCount,
      }),
    }
  }
  const result = (kind === "chat" ? chat : gift).safeParse(raw)
  if (!result.success) return null
  const data = result.data
  const user = {
    id: data.userId,
    username: data.uniqueId,
    nickname: data.nickname ?? data.uniqueId,
  }
  const key = JSON.stringify([room, kind, data.msgId])
  if ("comment" in data)
    return {
      room,
      key,
      event: appEventSchema.parse({
        ...base,
        user,
        type: "chat",
        message: data.comment,
      }),
    }
  // Protobuf defaults can be inherited, so Object.assign misses giftType=0.
  const giftType = data.giftType ?? data.gift?.gift_type
  if (
    giftType === undefined ||
    (data.gift?.gift_type !== undefined && giftType !== data.gift.gift_type)
  )
    return null
  const streak = giftType === 1
  if (streak && data.repeatEnd !== true) return null
  return {
    room,
    key:
      streak && data.groupId && data.groupId !== "0"
        ? JSON.stringify([room, "combo", user.id, data.giftId, data.groupId])
        : key,
    event: appEventSchema.parse({
      ...base,
      user,
      type: "gift",
      gift: {
        id: data.giftId,
        name: data.giftName,
        diamondValue: data.diamondCount,
      },
      count: data.repeatCount,
    }),
  }
}
