import { useEffect, useState } from "react"
import { appEventSchema, type AppEvent } from "@tikwiwid/shared"
import { Graphic } from "./Graphic"
import type { Layer } from "./model"

// One dashboard feed per mounted workspace. Simulator events stay out of live views.
export function useLive(enabled: boolean) {
  const [events, set] = useState<AppEvent[]>([]),
    [connected, status] = useState(false)
  useEffect(() => {
    if (!enabled) return
    const url = new URL("/ws?channel=dashboard", location.href)
    url.protocol = location.protocol === "https:" ? "wss:" : "ws:"
    let active = true,
      ws: WebSocket,
      timer = 0,
      backoff = 500
    function start() {
      ws = new WebSocket(url)
      ws.onopen = () => {
        status(true)
        backoff = 500
      }
      ws.onmessage = (m) => {
        let packet
        try { packet = JSON.parse(m.data) } catch { return }
        if (!active || packet?.type !== "event") return
        const event = appEventSchema.safeParse(packet.event).data
        if (event && event.source !== "simulator") set((old) => old.some(e=>e.id===event.id && e.source===event.source) ? old : [...old.slice(-499), event])
      }
      ws.onclose = () => {
        if (!active) return
        status(false)
        timer = window.setTimeout(start, backoff)
        backoff = Math.min(backoff * 2, 15000)
      }
    }
    start()
    return () => {
      active = false
      clearTimeout(timer)
      ws.close()
      status(false)
    }
  }, [enabled])
  return { events, connected }
}
export function LiveGraphic({ layer, events }: { layer: Layer; events: AppEvent[] }) {
  const [now, set] = useState(Date.now())
  useEffect(() => {
    const timer = setInterval(() => set(Date.now()), 160)
    return () => clearInterval(timer)
  }, [])
  return layer.widgetKind ? (
    <Graphic kind={layer.widgetKind} config={layer.widgetConfig} events={events} now={now} animate />
  ) : null
}
