import { once } from "node:events"
import { WebSocketServer } from "ws"

export async function startObsFixture() {
  const server = new WebSocketServer({ host: "127.0.0.1", port: 0 })
  await once(server, "listening")
  const address = server.address()
  if (!address || typeof address === "string") throw Error("Port unavailable")
  const calls: { requestType: string; requestData: Record<string, unknown> }[] =
    []
  const state = {
    streaming:false,recording:false,
    scene: "Studio",
    visible: true,
    enabled: false,
    text: "",
    fail: "",
    skip: "",
  }
  server.on("connection", (socket) => {
    const send = (op: number, d: unknown) =>
      socket.send(JSON.stringify({ op, d }))
    send(0, { obsWebSocketVersion: "5.5.0", rpcVersion: 1 })
    socket.on("message", (bytes) => {
      const { op, d } = JSON.parse(bytes.toString())
      if (op === 1) send(2, { negotiatedRpcVersion: 1 })
      if (op !== 6) return
      const { requestType, requestData, requestId } = d
      calls.push({ requestType, requestData })
      if (state.skip === requestType) return
      const replies: Record<string, unknown> = {
        GetRecordStatus:{outputActive:state.recording},GetStreamStatus:{outputActive:state.streaming},
        StartRecord:{},StopRecord:{},StartStream:{},StopStream:{},
        GetVersion: { obsVersion: "31.0.0" },
        GetCurrentProgramScene: { currentProgramSceneName: state.scene },
        GetSceneList: {
          currentProgramSceneName: state.scene,
          scenes: [{ sceneName: "Studio" }, { sceneName: "Istirahat" }],
        },
        GetSceneItemList: {
          sceneItems: [
            {
              sceneItemId: 3,
              sourceName: "Judul",
              sceneItemEnabled: state.visible,
              inputKind: "text_ft2_source_v2",
              privateSetting: "do-not-return",
            },
            {
              sceneItemId: 4,
              sourceName: "Kamera",
              sceneItemEnabled: true,
              inputKind: "video_capture_device",
            },
          ],
        },
        GetSourceFilterList: {
          filters: [
            {
              filterName: "Warna",
              filterEnabled: state.enabled,
              filterSettings: { password: "do-not-return" },
            },
          ],
        },
        GetHotkeyList: { hotkeys: ["OBSBasic.StartRecording", "Custom.Mute"] },
        SetCurrentProgramScene: {},
        SetSceneItemEnabled: {},
        SetSourceFilterEnabled: {},
        SetInputSettings: {},
        TriggerHotkeyByName: {},
      }
      const result = requestType in replies && requestType !== state.fail
      if (result) {
        if(requestType==="StartStream"||requestType==="StopStream")state.streaming=requestType==="StartStream"
        if(requestType==="StartRecord"||requestType==="StopRecord")state.recording=requestType==="StartRecord"
        if (requestType === "SetCurrentProgramScene")
          state.scene = requestData.sceneName
        if (requestType === "SetSceneItemEnabled")
          state.visible = requestData.sceneItemEnabled
        if (requestType === "SetSourceFilterEnabled")
          state.enabled = requestData.filterEnabled
        if (requestType === "SetInputSettings")
          state.text = requestData.inputSettings.text
      }
      send(7, {
        requestType,
        requestId,
        requestStatus: {
          result,
          code: result ? 100 : 600,
          comment: result ? "" : "do-not-return",
        },
        responseData: replies[requestType],
      })
    })
  })
  return {
    port: address.port,
    calls,
    state,
    close() {
      for (const socket of server.clients) socket.terminate()
      server.close()
    },
  }
}
if (import.meta.main)
  console.log("OBS fixture port", (await startObsFixture()).port)
