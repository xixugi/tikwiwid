import { z } from "zod"

// ============ OBS Types ============

export const obsName = z.string().min(1).max(512)
export type ObsName = z.infer<typeof obsName>

export const obsActionSchema = z.any()
export type ObsAction = any

export interface ObsSource {
  sourceId: number
  sourceName: string
  sourceType: string
}

export interface ObsFilter {
  filterIndex: number
  filterName: string
  filterEnabled: boolean
}

// ============ Events ============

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

// ============ Rules & Automation ============

export const ruleTriggerSchema = z.discriminatedUnion("type", [
  z.strictObject({
    type: z.literal("chat"),
    contains: z.string().optional(),
  }),
  z.strictObject({
    type: z.literal("gift"),
    giftName: z.string().min(1).max(100),
    minCount: z.number().int().nonnegative().default(1),
    minDiamonds: z.number().int().nonnegative().default(0),
  }),
  z.strictObject({
    type: z.literal("donation"),
    minAmount: z.number().int().nonnegative().default(0),
  }),
  z.strictObject({
    type: z.literal("command"),
    command: z.string().regex(/^![\w]{1,20}$/).min(2).max(21),
  }),
  z.strictObject({
    type: z.literal("viewer_count"),
    minViewers: z.number().int().nonnegative(),
  }),
])
export type RuleTrigger = z.infer<typeof ruleTriggerSchema>

export const ruleActionSchema = z.discriminatedUnion("type", [
  z.strictObject({
    type: z.literal("alert"),
    text: z.string(),
    durationMs: z.number().int(),
  }),
  z.strictObject({
    type: z.literal("chime"),
  }),
  z.strictObject({
    type: z.literal("obs_scene"),
    sceneName: z.string(),
  }),
  z.strictObject({
    type: z.literal("obs_recording"),
    action: z.enum(["start", "stop", "pause", "resume"]),
  }),
  z.strictObject({
    type: z.literal("obs_streaming"),
    action: z.enum(["start", "stop"]),
  }),
  z.strictObject({
    type: z.literal("obs_source_visibility"),
    sourceName: z.string(),
    visible: z.boolean(),
  }),
  z.strictObject({
    type: z.literal("setText"),
    sourceName: z.string(),
    text: z.string(),
  }),
  z.strictObject({
    type: z.literal("setFilterEnabled"),
    sourceName: z.string(),
    filterName: z.string(),
    enabled: z.boolean(),
  }),
  z.strictObject({
    type: z.literal("delay"),
    ms: z.number().int(),
  }),
])
export type RuleAction = z.infer<typeof ruleActionSchema>

export function isObsAction(action: RuleAction) {
  return (
    action.type !== "delay" &&
    action.type !== "alert" &&
    action.type !== "chime"
  )
}

const cooldown = z.number().int().min(0).max(86400000)
export const ruleSchema = z.strictObject({
  id: z.string().regex(/^[a-zA-Z0-9_-]{1,80}$/),
  name: z.string().trim().min(1).max(100),
  enabled: z.boolean(),
  trigger: ruleTriggerSchema,
  actions: z
    .array(ruleActionSchema)
    .min(1)
    .max(20)
    .refine((actions) => actions.some((a) => a.type !== "delay")),
  priority: z.number().int().min(0).max(100),
  mode: z.enum(["queue", "skip"]),
  cooldownMs: cooldown,
  userCooldownMs: cooldown,
})
export const rulesSchema = z
  .array(ruleSchema)
  .max(100)
  .refine((list) => new Set(list.map((r) => r.id)).size === list.length)
export type Rule = z.infer<typeof ruleSchema>

// ============ Services & Connections ============

export const services = [
  "tiktok",
  "obs",
  "saweria",
  "trakteer",
  "sociabuzz",
  "generic",
] as const
export const serviceSchema = z.enum(services)
export type Service = z.infer<typeof serviceSchema>

const secret = z
  .string()
  .max(4096)
  .refine((value) => value.trim().length > 0)
  .nullable()
  .optional()
const donationSettings = z.strictObject({ secret })

export const connectionSchemas = {
  tiktok: z.strictObject({
    username: z
      .string()
      .trim()
      .transform((value) => value.replace(/^@/, ""))
      .refine((value) => /^[a-zA-Z0-9_.]{1,24}$/.test(value)),
  }),
  obs: z.strictObject({
    host: z
      .string()
      .trim()
      .toLowerCase()
      .max(253)
      .refine((value) => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)*$/.test(value)),
    port: z.number().int().min(1).max(65535),
    secret,
  }),
  saweria: donationSettings,
  trakteer: donationSettings,
  sociabuzz: donationSettings,
  generic: z.strictObject({
    secret: z
      .string()
      .refine((value) => /^[!-~]{16,256}$/.test(value))
      .nullable(),
  }),
}

export type LiveReason = "offline" | "ended" | "unavailable" | "interrupted"
export type ConnectionView = {
  reason?: LiveReason
  lastDonationAt?: number
  id: Service
  state:
    | "connected"
    | "disconnected"
    | "connecting"
    | "disconnecting"
    | "reconnecting"
    | "error"
  audience?: number
  url?: string
  error?: string
}

// ============ Widgets ============

export const widgetKinds = [
  "alert",
  "chat",
  "event-list",
  "donation-goal",
  "follower-goal",
  "subscriber-goal",
  "tip-jar",
  "stream-boss",
  "media-share",
  "polling",
  "viewer-count",
  "sponsor-banner",
  "custom",
] as const
export const widgetKindSchema = z.enum(widgetKinds)
export type WidgetKind = z.infer<typeof widgetKindSchema>

export const widgetConfigSchema = z.strictObject({
  enabled: z.boolean(),
  accent: z.string().regex(/^#[a-fA-F0-9]{6}$/),
  fontSize: z.number().int().min(12).max(64),
  durationMs: z.number().int().min(1000).max(60000),
  maxMessages: z.number().int().min(1).max(30),
  preset: z.string().max(60).optional(),
  mediaUrl: z.string().url().optional(),
  mediaType: z.enum(["audio", "video"]).optional(),
  background: z.string().regex(/^#[a-fA-F0-9]{6}$/).optional(),
  textColor: z.string().regex(/^#[a-fA-F0-9]{6}$/).optional(),
  radius: z.number().int().min(0).max(32).optional(),
  padding: z.number().int().min(0).max(48).optional(),
  entrance: z.enum(["fade", "slide", "pop"]).optional(),
  exit: z.enum(["fade", "slide"]).optional(),
  customHtml: z.string().max(100000).optional(),
  customCss: z.string().max(100000).optional(),
  customJs: z.string().max(100000).optional(),
})
export type WidgetConfig = z.infer<typeof widgetConfigSchema>

export const defaultWidgetConfig: WidgetConfig = {
  enabled: true,
  accent: "#bc9bff",
  fontSize: 22,
  durationMs: 5000,
  maxMessages: 6,
}
