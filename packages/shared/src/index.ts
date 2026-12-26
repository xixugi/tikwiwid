import { z } from "zod"

export const eventSourceSchema = z.enum([
  "tiktok",
  "saweria",
  "trakteer",
  "sociabuzz",
  "webhook",
  "simulator",
])

export type EventSource = z.infer<typeof eventSourceSchema>

const baseEventSchema = z.object({
  id: z.string().uuid(),
  source: eventSourceSchema,
  timestamp: z.number().int().nonnegative(),
  user: z.object({
    id: z.string(),
    username: z.string(),
    nickname: z.string(),
    avatarUrl: z.string().optional(),
  }).optional(),
  raw: z.unknown().optional(),
})

export const chatEventSchema = baseEventSchema.extend({
  type: z.literal("chat"),
  message: z.string(),
})

export const giftEventSchema = baseEventSchema.extend({
  type: z.literal("gift"),
  gift: z.object({
    id: z.number(),
    name: z.string(),
    diamondValue: z.number().nonnegative(),
    imageUrl: z.string().optional(),
  }),
  count: z.number().int().positive(),
})

export const donationEventSchema = baseEventSchema.extend({
  type: z.literal("donation"),
  amount: z.number().nonnegative(),
  currency: z.literal("IDR"),
  message: z.string().optional(),
  donorName: z.string(),
})

export const viewerCountEventSchema = baseEventSchema.extend({
  type: z.literal("viewer_count"),
  count: z.number().int().nonnegative(),
})

export const likeEventSchema = baseEventSchema.extend({
  type: z.literal("like"),
  count: z.number().int().positive(),
})

export const followEventSchema = baseEventSchema.extend({
  type: z.literal("follow"),
})

export const shareEventSchema = baseEventSchema.extend({
  type: z.literal("share"),
})

export const joinEventSchema = baseEventSchema.extend({
  type: z.literal("join"),
})

export const streamStatusEventSchema = baseEventSchema.extend({
  type: z.literal("stream_status"),
  status: z.enum(["live", "ended"]),
})

export const appEventSchema = z.discriminatedUnion("type", [
  chatEventSchema,
  giftEventSchema,
  donationEventSchema,
  viewerCountEventSchema,
  likeEventSchema,
  followEventSchema,
  shareEventSchema,
  joinEventSchema,
  streamStatusEventSchema,
])

export type AppEvent = z.infer<typeof appEventSchema>

export const overlayAlertCommandSchema = z.object({
  type: z.literal("alert"),
  id: z.string().uuid(),
  event: appEventSchema,
  durationMs: z.number().int().min(1000).max(30000),
})

export type OverlayAlertCommand = z.infer<typeof overlayAlertCommandSchema>

export const overlayPacketSchema = z.object({
  type: z.literal("overlay.alert"),
  command: overlayAlertCommandSchema,
})

export type OverlayPacket = z.infer<typeof overlayPacketSchema>
