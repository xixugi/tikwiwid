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
