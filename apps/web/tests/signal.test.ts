import { test, expect } from "bun:test"
import { frame, makeLayer, pose } from "../src/signal/model"
import { matching } from "../src/signal/Graphic"
import { widgetKinds, defaultWidgetConfig, widgetConfigSchema, type AppEvent } from "@tikwiwid/shared"
import { collections } from "../src/signal/model"
import { meta } from "../src/widgetCatalog"
test("every collection and catalog item has a renderable definition", () => {
  for (const collection of collections)
    expect(widgetConfigSchema.safeParse({ ...defaultWidgetConfig, collection }).success).toBeTrue()
  for (const kind of widgetKinds) expect(meta[kind].name).toBeTruthy()
})
test("keyframes interpolate transform, color and opacity in scene coordinates", () => {
  const l = makeLayer({ kind: "shape", id: "a", name: "A", description: "", category: "" })
  const a = { ...frame(l, 0), x: 10, color: "#000000" }
  const b = { ...a, t: 1000, x: 60, color: "#ffffff", opacity: 0, rotation: 90 }
  const layer = { ...l, frames: [a, b] }
  expect(pose(layer, 500)).toMatchObject({ x: 35, color: "#808080", opacity: 50, rotation: 45 })
  expect(pose(layer, 2000).x).toBe(60)
  expect(pose({ ...layer, ease: "Hold" }, 500).x).toBe(10)
})
test("provider and event filters respect the widget's data type", () => {
  const events: AppEvent[] = [
    { id: crypto.randomUUID(), source: "tiktok", timestamp: 1, type: "follow" },
    {
      id: crypto.randomUUID(),
      source: "webhook",
      type: "donation",
      donorName: "Test",
      timestamp: 1,
      amount: 50,
      currency: "IDR",
    },
  ]
  expect(matching("alert", { binding: "follow" }, events)).toEqual([events[0]])
  expect(matching("donation-goal", { providers: ["tiktok"] }, events)).toEqual([])
  expect(matching("leaderboard", {}, events)).toEqual([events[1]])
})

import { appendEvent } from "../src/signal/session"
test("session goals keep earlier gifts and donations after the display window", () => {
  let window: AppEvent[] = []
  for (let i = 0; i < 200; i++)
    window = appendEvent("donation-goal", window, {
      id: String(i),
      type: "donation",
      timestamp: i,
      source: "saweria",
      currency: "IDR",
      amount: 1200,
      donorName: "A",
    })
  expect(window).toHaveLength(1)
  expect(window[0]).toMatchObject({ amount: 240000 })
})
