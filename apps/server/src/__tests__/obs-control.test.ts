import { beforeAll, afterAll, it, expect, vi } from "vitest"
import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { startObsFixture } from "./fixtures/obs-server"

const dir = mkdtempSync(join(tmpdir(), "obs-control-"))
let app: typeof import("../index").app
let fixture: Awaited<ReturnType<typeof startObsFixture>>
const key = "test-only-obs-control-key"
const headers = { authorization: "Bearer " + key }
const get = (path: string) => app.inject({ url: "/api/obs/" + path, headers })
const action = (payload: object) =>
  app.inject({ method: "POST", url: "/api/obs/action", headers, payload })
const link = (action: string) =>
  app.inject({ method: "POST", url: "/api/connectors/obs/" + action, headers })
const target = { sceneName: "Studio", sourceName: "Judul", sceneItemId: 3 }
beforeAll(async () => {
  vi.stubEnv("DATABASE_URL", join(dir, "obs.db"))
  vi.stubEnv("API_KEY", key)
  vi.stubEnv("LOG_LEVEL", "fatal")
  app = (await import("../index")).app
  fixture = await startObsFixture()
  await app.inject({
    method: "PUT",
    url: "/api/connections/obs",
    headers,
    payload: { host: "127.0.0.1", port: fixture.port },
  })
})
afterAll(async () => {
  await app?.close()
  fixture?.close()
  vi.unstubAllEnvs()
  rmSync(dir, { recursive: true, force: true })
})

it("requires authentication and reports disconnected explicitly", async () => {
  expect((await app.inject({ url: "/api/obs/scenes" })).statusCode).toBe(401)
  expect(
    (
      await app.inject({
        method: "POST",
        url: "/api/obs/action",
        payload: { type: "switchScene", sceneName: "Studio" },
        headers: { authorization: "Bearer wrong" },
      })
    ).statusCode,
  ).toBe(401)
  expect((await get("scenes")).statusCode).toBe(503)
  expect(
    (await action({ type: "switchScene", sceneName: "Studio" })).json().code,
  ).toBe("OBS_DISCONNECTED")
})
it("lists OBS choices without exposing settings", async () => {
  expect((await link("connect")).statusCode).toBe(200)
  try {
    expect((await get("status")).json().status).toMatchObject({
      connectionState: "connected",
      activeScene: "Studio",
      obsVersion: "31.0.0",
    })
    expect((await get("scenes")).json()).toEqual({
      activeScene: "Studio",
      scenes: ["Studio", "Istirahat"],
    })
    const items = await get("sources?sceneName=Studio")
    expect(items.body).not.toContain("do-not-return")
    expect(items.json().sources[0]).toMatchObject({
      sceneItemId: 3,
      sourceName: "Judul",
      visible: true,
      isText: true,
    })
    expect((await get("filters?sourceName=Judul")).json()).toEqual({
      filters: [{ filterName: "Warna", enabled: false }],
    })
    expect((await get("hotkeys")).json().hotkeys).toContain("Custom.Mute")
    expect((await get("sources")).statusCode).toBe(400)
  } finally {
    await link("disconnect")
  }
})
it("executes the five allowed operations once and blocks unconfirmed hotkeys", async () => {
  await link("connect")
  try {
    const hotkey = {
      type: "triggerHotkey",
      hotkeyName: "OBSBasic.StartRecording",
    }
    expect((await action(hotkey)).statusCode).toBe(400)
    expect((await action({ ...hotkey, confirmed: false })).statusCode).toBe(400)
    expect((await action({ type: "StartStream" })).statusCode).toBe(400)
    expect(
      (await action({ type: "switchScene", sceneName: "Studio", extra: true }))
        .statusCode,
    ).toBe(400)
    expect(
      (
        await action({
          type: "setText",
          ...target,
          sceneItemId: 4,
          sourceName: "Kamera",
          text: "wrong",
        })
      ).statusCode,
    ).toBe(409)
    expect(
      (
        await action({
          type: "setSourceVisibility",
          ...target,
          sceneItemId: 42,
          visible: false,
        })
      ).statusCode,
    ).toBe(409)
    expect(
      (await action({ ...hotkey, hotkeyName: "unknown", confirmed: true }))
        .statusCode,
    ).toBe(409)
    for (const command of [
      { type: "switchScene", sceneName: "Istirahat" },
      { type: "setSourceVisibility", ...target, visible: false },
      {
        type: "setFilterEnabled",
        ...target,
        filterName: "Warna",
        enabled: true,
      },
      { type: "setText", ...target, text: "Selamat datang" },
      { ...hotkey, confirmed: true },
    ])
      expect((await action(command)).statusCode).toBe(200)
    expect(fixture.state).toMatchObject({
      scene: "Istirahat",
      visible: false,
      enabled: true,
      text: "Selamat datang",
    })
    expect(
      fixture.calls
        .filter((c) => /^(Set|Trigger)/.test(c.requestType))
        .map((c) => c.requestType),
    ).toEqual([
      "SetCurrentProgramScene",
      "SetSceneItemEnabled",
      "SetSourceFilterEnabled",
      "SetInputSettings",
      "TriggerHotkeyByName",
    ])
    expect((await get("status")).json().status.activeScene).toBe("Istirahat")
    fixture.state.fail = "SetCurrentProgramScene"
    const failed = await action({ type: "switchScene", sceneName: "Studio" })
    expect(failed.statusCode).toBe(502)
    expect(failed.body).not.toContain("do-not-return")
  } finally {
    await link("disconnect")
  }
})

it("rejects overlapping commands and times out without a late write", async () => {
  fixture.state.fail = ""
  await link("connect")
  const start = fixture.calls.length
  fixture.state.skip = "GetSceneList"
  try {
    const command = { type: "switchScene", sceneName: "Studio" }
    const first = action(command).then((response) => response)
    await expect.poll(() => fixture.calls.length).toBeGreaterThan(start)
    expect((await action(command)).statusCode).toBe(409)
    expect((await first).statusCode).toBe(504)
    expect(fixture.calls.slice(start).map((call) => call.requestType)).toEqual([
      "GetSceneList",
    ])
  } finally {
    fixture.state.skip = ""
    await link("disconnect")
  }
}, 10000)

it("disables controls without a server key", async () => {
  const { default: fastify } = await import("fastify")
  const { registerObsControls } = await import("../api/obs")
  const { ConnectorManager } = await import("../connectors/manager")
  const { TypedEventBus } = await import("../core/event-bus")
  const local = fastify()
  try {
    await registerObsControls(local, new ConnectorManager(new TypedEventBus()))
    const result = await local.inject({
      method: "POST",
      url: "/api/obs/action",
      headers,
      payload: { type: "switchScene", sceneName: "Studio" },
    })
    expect(result.statusCode).toBe(503)
    expect(result.json().code).toBe("OBS_KEY_REQUIRED")
  } finally {
    await local.close()
  }
})

it("requires confirmation and reports actual OBS outputs",async()=>{
 const url="/api/obs/outputs"
 const method="POST" as const
 await link("connect")
 try {
  expect((await app.inject({url})).statusCode).toBe(401)
  expect((await app.inject({url,method,headers,payload:{output:"recording",enabled:true}})).statusCode).toBe(400)
  for(const output of ["streaming","recording"]){
   for(const enabled of [true,false]){
    const res=await app.inject({url,method,headers,payload:{output,enabled,confirmed:true}})
    expect(res.statusCode).toBe(200)
    expect(res.json()[output]).toBe(enabled)
    expect((await get("outputs")).json()[output]).toBe(enabled)
   }
  }
 }finally{await link("disconnect")}
})
