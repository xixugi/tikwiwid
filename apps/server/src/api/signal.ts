import { z } from "zod"
import { widgetConfigSchema, widgetKindSchema } from "@tikwiwid/shared"

const num = z.number().min(-100000).max(100000)
const color = z.string().regex(/^#[a-f0-9]{6}$/i)
const timing = z.number().int().min(0).max(120000)
const frame = z.object({
  t: timing,
  x: num,
  y: num,
  opacity: num,
  rotation: num,
  blur: num,
  scale: num,
  reveal: num,
  visible: z.boolean(),
  color,
})
const layer = frame.partial().extend({
  id: z.string().max(160),
  name: z.string().max(256),
  x: num,
  y: num,
  width: num.positive(),
  height: num.positive(),
  visible: z.boolean(),
  type: z.enum(["text", "shape", "image", "video", "browser", "audio", "widget"]),
  widgetKind: widgetKindSchema.optional(),
  widgetConfig: widgetConfigSchema.optional(),
  mediaUrl: z
    .string()
    .url()
    .regex(/^https?:\/\//i)
    .optional(),
  text: z.string().max(10000).optional(),
  frames: z.array(frame).max(500).optional(),
  trigger: z.enum(["Timeline", "Event"]).optional(),
  effect: z.string().max(64).optional(),
  ease: z.string().max(64).optional(),
  loop: z.boolean().optional(),
  duration: timing.positive().optional(),
  delay: timing.optional(),
  stroke: num.optional(),
  borderColor: color.optional(),
  fill: color.optional(),
  radius: num.optional(),
  pad: num.optional(),
  anchor: z.string().max(18).optional(),
  blend: z.enum(["normal", "screen", "multiply", "overlay"]).optional(),
  shadow: z.boolean().optional(),
  clip: z.boolean().optional(),
  caps: z.boolean().optional(),
  fontSize: num.optional(),
  fontFamily: z.string().max(80).optional(),
  tracking: num.optional(),
  weight: num.optional(),
  leading: num.optional(),
  outline: num.optional(),
  align: z.enum(["left", "right", "center"]).optional(),
})
const dimension = z.number().int().min(64).max(8192)
export const snapshot = z
  .object({
    id: z.string().max(160),
    name: z.string().max(256),
    width: dimension.default(1920),
    height: dimension.default(1080),
    sources: z.array(layer).min(1).max(256),
    length: timing.positive().default(6000),
    loopStart: timing.optional(),
    loopEnd: timing.optional(),
  })
  .refine((s) => (s.loopStart ?? 0) < (s.loopEnd ?? s.length) && (s.loopEnd ?? s.length) <= s.length)
