import { appEventSchema, type AppEvent } from "@tikwiwid/shared"
import { z } from "zod"
import { readApiResponse } from "@/lib/api"
import { serverBaseUrl } from "@/lib/events"

const simulatorResponseSchema = z.object({ event: appEventSchema })

export async function publishSimulatorEvent(event: AppEvent): Promise<AppEvent> {
  const response = await fetch(`${serverBaseUrl()}/api/simulator/events`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(event),
  })
  const data = await readApiResponse(
    response,
    simulatorResponseSchema,
    "Event simulator gagal dikirim",
  )
  return data.event
}
