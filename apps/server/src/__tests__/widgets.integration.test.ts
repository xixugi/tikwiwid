import { beforeAll, afterAll, expect, it, vi } from "vitest"
import { mkdtempSync, rmSync } from "node:fs"
import { join } from "node:path"
import { tmpdir } from "node:os"
import { once } from "node:events"
import { WebSocket } from "ws"
import { defaultWidgetConfig } from "@tikwiwid/shared"
const dir = mkdtempSync(join(tmpdir(), "widgets-"))
const headers = { authorization: "Bearer local-api-fixture" }
let app: typeof import("../index").app
let url: string
beforeAll(async () => {
  vi.stubEnv("DATABASE_URL", join(dir, "widgets.db"))
  vi.stubEnv("OVERLAY_TOKEN", "widget-fixture")
  vi.stubEnv("API_KEY", "local-api-fixture")
  vi.stubEnv("LOG_LEVEL", "fatal")
  app = (await import("../index")).app
  url =
    (await app.listen({ host: "127.0.0.1", port: 0 })).replace("http:", "ws:") +
    "/ws?channel=overlay&token=widget-fixture&widget="
})
afterAll(async () => {
  await app?.close()
  vi.unstubAllEnvs()
  rmSync(dir, { recursive: true, force: true })
})

it("keeps the token out of settings and protects source and changes", async () => {
  const read = await app.inject({ url: "/api/widgets" })
  expect(read.body).not.toContain("widget-fixture")
  expect(read.json().widgets.chat).toEqual(defaultWidgetConfig)
  const source = { method: "POST" as const, url: "/api/widgets/source" }
  expect((await app.inject(source)).statusCode).toBe(401)
  expect((await app.inject({ ...source, headers })).json()).toEqual({
    token: "widget-fixture",
  })
  const change = {
    method: "PUT" as const,
    url: "/api/widgets/chat",
    payload: defaultWidgetConfig,
  }
  expect((await app.inject(change)).statusCode).toBe(401)
  expect(
    (
      await app.inject({
        ...change,
        headers,
        payload: { ...defaultWidgetConfig, maxMessages: 0 },
      })
    ).statusCode,
  ).toBe(400)
})

it("pushes config, restores it after reconnect and isolates preview chat", async () => {
  const connect = (kind: string) => {
    const ws = new WebSocket(url + kind)
    const messages: { type: string }[] = []
    ws.on("message", (data) => messages.push(JSON.parse(data.toString())))
    return { ws, messages }
  }
  const live = connect("chat"),
    preview = connect("chat&preview=1"),
    alert = connect("alert")
  const clients = [live, preview, alert]
  try {
    await expect
      .poll(() => clients.map((c) => c.messages.length))
      .toEqual([1, 1, 1])
    const config = { ...defaultWidgetConfig, fontSize: 36 }
    expect(
      (
        await app.inject({
          method: "PUT",
          url: "/api/widgets/chat",
          headers,
          payload: config,
        })
      ).statusCode,
    ).toBe(200)
    await expect
      .poll(() => live.messages[1])
      .toEqual({ type: "widget_config", widget: "chat", config })
    live.ws.close()
    await once(live.ws, "close")
    const restored = connect("chat")
    clients.push(restored)
    await expect.poll(() => restored.messages[0]).toEqual(live.messages[1])
    for (const data of [
      {
        type: "gift",
        gift: { id: 1, name: "Rose", diamondValue: 1 },
        count: 2,
      },
      { type: "chat", message: "Halo" },
    ]) {
      const result = await app.inject({
        method: "POST",
        url: "/api/events/publish",
        payload: {
          source: "simulator",
          timestamp: 1,
          id: crypto.randomUUID(),
          ...data,
        },
      })
      expect(result.statusCode).toBe(201)
    }
    await expect
      .poll(() => preview.messages.map((p) => p.type))
      .toEqual(["widget_config", "widget_config", "event"])
    expect(preview.messages[2]).toMatchObject({ event: { message: "Halo" } })
    expect(restored.messages).toHaveLength(1)
    expect(alert.messages).toHaveLength(1)
  } finally {
    for (const c of clients) c.ws.terminate()
  }
})

it("supports persistent unique widget instance CRUD", async () => {
  const created = await app.inject({
    method: "POST",
    url: "/api/widget-instances",
    headers,
    payload: {
      kind: "chat",
      name: "Chat Scene A",
      config: { ...defaultWidgetConfig, fontSize: 28 },
    },
  })
  expect(created.statusCode).toBe(201)
  const id = created.json().instance.id as string
  expect(id).toBeTruthy()
  expect(created.json().instance.name).toBe("Chat Scene A")

  const fetched = await app.inject({ url: `/api/widget-instances/${id}` })
  expect(fetched.statusCode).toBe(200)
  expect(fetched.json().instance.config.fontSize).toBe(28)

  const updated = await app.inject({
    method: "PUT",
    url: `/api/widget-instances/${id}`,
    headers,
    payload: {
      name: "Chat Scene B",
      config: { ...defaultWidgetConfig, fontSize: 32 },
    },
  })
  expect(updated.statusCode).toBe(200)
  expect(updated.json().instance.name).toBe("Chat Scene B")
  expect(updated.json().instance.config.fontSize).toBe(32)

  const list = await app.inject({ url: "/api/widget-instances" })
  expect(list.statusCode).toBe(200)
  expect(list.json().instances.some((i: { id: string }) => i.id === id)).toBe(true)

  const deleted = await app.inject({
    method: "DELETE",
    url: `/api/widget-instances/${id}`,
    headers,
  })
  expect(deleted.statusCode).toBe(200)
  expect(deleted.json()).toEqual({ deleted: true, id })

  const afterDelete = await app.inject({ url: `/api/widget-instances/${id}` })
  expect(afterDelete.statusCode).toBe(404)
})

it("publishes an isolated transparent composition and restores the immutable snapshot over WS",async()=>{
 const payload={id:"scene",name:"Output",width:1080,height:1920,privateNote:"editor only",sources:[{id:"g",name:"Goal",x:5,y:7,width:50,height:10,type:"widget",visible:true,widgetKind:"gift-goal",widgetConfig:{...defaultWidgetConfig,collection:"Arcade",target:300}}]}
 const publish={method:"POST" as const,url:"/api/signal/publish",payload}
 expect((await app.inject(publish)).statusCode).toBe(401)
 const result=await app.inject({...publish,headers})
 expect(result.statusCode).toBe(200)
 const id=result.json().id
 for(let n=0;n<2;n++){
 const ws=new WebSocket(url+"alert&composition="+id)
 try{
 const [data]=await once(ws,"message")
 const packet=JSON.parse(data.toString())
 expect(packet.type).toBe("composition")
 expect(packet.scene.sources).toEqual(payload.sources)
 expect(packet.scene.width).toBe(1080)
 expect(packet.scene.height).toBe(1920)
 expect(packet.scene.privateNote).toBeUndefined()
 }finally{ws.terminate()}
 }
})

it("merges dashboard changes without losing other settings",async()=>{
 const url="/api/settings"
 const method="PATCH" as const
 expect((await app.inject({method,url,payload:{workspace:"x"}})).statusCode).toBe(401)
 for(const payload of [{studio_local_state:"scene data"},{workspace:"QA"}]){
  expect((await app.inject({method,url,headers,payload})).statusCode).toBe(200)
 }
 expect((await app.inject({url,headers})).json().settings).toMatchObject({workspace:"QA",studio_local_state:"scene data"})
 expect((await app.inject({method,url,headers,payload:[]})).statusCode).toBe(400)
})
