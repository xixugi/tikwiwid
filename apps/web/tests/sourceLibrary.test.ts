import { expect, test } from "bun:test"
import { defaultWidgetConfig, widgetKinds } from "@tikwiwid/shared"
import { libraryEntries, safeUrl } from "../src/sourceLibrary"

test("all library kinds stay available with separate presets and saved instances", () => {
  const config = {...defaultWidgetConfig, accent:"#123456"}
  const entries = libraryEntries({
    widgets:{chat:defaultWidgetConfig},
    instances:[{id:"wi1",kind:"chat",name:"My Chat",config}],
  })
  expect(entries.filter(e => !e.instanceId).map(e => e.widgetKind)).toEqual([...widgetKinds])
  expect(entries.find(e => e.instanceId === "wi1")?.widgetConfig).toEqual(config)
  expect(entries.find(e => e.id === "widget-chat")?.widgetConfig).toEqual(defaultWidgetConfig)
})

test("source picker reads saved media, sounds, overlays and dashboard sources", () => {
  const url = "https://example.test/sample"
  const entries = libraryEntries({
    media:[{id:"1",name:"Media",kind:"image",url}],
    sounds:[{id:"1",name:"Jingle",source:url}],
    "saved-overlays":[{id:"1",name:"Graphic"}],
    settings:{sources:JSON.stringify({sources:[{id:"1",name:"Title",type:"text",opacity:40}]})},
  })
  expect(entries.slice(-4).map(e => e.kind)).toEqual(["image","overlay","audio","text"])
  expect(entries.at(-1)?.opacity).toBe(40)
  expect(safeUrl("javascript:void(0)")).toBeUndefined()
  expect(libraryEntries({settings:{sources:"invalid"}})).toHaveLength(widgetKinds.length)
})
