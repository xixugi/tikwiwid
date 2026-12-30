import type OBSWebSocket from "obs-websocket-js/json"
import { z } from "zod"
import {
  obsName,
  type ObsAction,
  type ObsSource,
  type ObsFilter,
} from "@tikwiwid/shared"

export class ObsTargetChanged extends Error {}
export class ObsTimeout extends Error {}

const sceneList = z.object({
  currentProgramSceneName: obsName,
  scenes: z.array(z.object({ sceneName: obsName })),
})
const sceneItems = z.array(
  z.object({
    sceneItemId: z.int().nonnegative(),
    sourceName: obsName,
    sceneItemEnabled: z.boolean(),
    inputKind: z.string().nullish(),
  }),
)
const filters = z.array(
  z.object({ filterName: obsName, filterEnabled: z.boolean() }),
)

// Bound each individual RPC so a timed-out lookup cannot trigger a later write.
async function rpc<T>(promise: Promise<T>) {
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new ObsTimeout()), 5000)
      }),
    ])
  } finally {
    clearTimeout(timer)
  }
}

export class ObsControls {
  constructor(
    private client: OBSWebSocket,
    private onScene: (scene: string) => void,
  ) {}
  async outputs(){
    const [stream,record]=await Promise.all([
      rpc(this.client.call("GetStreamStatus")),
      rpc(this.client.call("GetRecordStatus"))
    ])
    return {streaming:z.boolean().parse(stream.outputActive),recording:z.boolean().parse(record.outputActive)}
  }
  async changeOutput(output:"streaming"|"recording",enabled:boolean){
    const before=await this.outputs()
    if(before[output]===enabled) return before
    if(output==="streaming"){
      if(enabled)await rpc(this.client.call("StartStream"))
      else await rpc(this.client.call("StopStream"))
    }else{
      if(enabled)await rpc(this.client.call("StartRecord"))
      else await rpc(this.client.call("StopRecord"))
    }
    return this.outputs()
  }
  async scenes() {
    const result = sceneList.parse(await rpc(this.client.call("GetSceneList")))
    return {
      activeScene: result.currentProgramSceneName,
      scenes: result.scenes.map((scene) => scene.sceneName),
    }
  }
  async sources(sceneName: string): Promise<ObsSource[]> {
    const result = await rpc(
      this.client.call("GetSceneItemList", { sceneName }),
    )
    return sceneItems.parse(result.sceneItems).map((item) => ({
      sceneItemId: item.sceneItemId,
      sourceName: item.sourceName,
      visible: item.sceneItemEnabled,
      isText: /^text_(?:gdiplus|ft2_source)(?:_v\d+)?$/.test(
        item.inputKind ?? "",
      ),
    }))
  }
  async filters(sourceName: string): Promise<ObsFilter[]> {
    const result = await rpc(
      this.client.call("GetSourceFilterList", { sourceName }),
    )
    return filters.parse(result.filters).map((filter) => ({
      filterName: filter.filterName,
      enabled: filter.filterEnabled,
    }))
  }
  async hotkeys() {
    const result = await rpc(this.client.call("GetHotkeyList"))
    return z.array(obsName).parse(result.hotkeys)
  }
  async execute(action: ObsAction) {
    if (action.type === "transition") {
      await rpc(this.client.call("SetCurrentSceneTransition", {
        transitionName: action.transitionName,
        ...(action.durationMs !== undefined ? { transitionDuration: action.durationMs } : {}),
      }))
      try {
        await rpc(this.client.call("TriggerStudioModeTransition"))
      } catch {
        // OBS versions without studio mode use the regular transition RPC.
        await rpc((this.client.call as any)("TriggerCurrentProgramSceneTransition"))
      }
      return
    }
    if (action.type === "triggerHotkey") {
      if (!(await this.hotkeys()).includes(action.hotkeyName))
        throw new ObsTargetChanged()
      return rpc(
        this.client.call("TriggerHotkeyByName", {
          hotkeyName: action.hotkeyName,
        }),
      )
    }
    const { sceneName } = action
    if (action.type === "switchScene") {
      if (!(await this.scenes()).scenes.includes(sceneName))
        throw new ObsTargetChanged()
      await rpc(this.client.call("SetCurrentProgramScene", { sceneName }))
      this.onScene(sceneName)
      return
    }
    const { sceneItemId, sourceName } = action
    const source = (await this.sources(sceneName)).find(
      (s) => s.sceneItemId === sceneItemId && s.sourceName === sourceName,
    )
    if (!source) throw new ObsTargetChanged()
    if (action.type === "setSourceVisibility") {
      return rpc(
        this.client.call("SetSceneItemEnabled", {
          sceneName,
          sceneItemId,
          sceneItemEnabled: action.visible,
        }),
      )
    }
    if (action.type === "setFilterEnabled") {
      if (
        !(await this.filters(sourceName)).some(
          (f) => f.filterName === action.filterName,
        )
      )
        throw new ObsTargetChanged()
      return rpc(
        this.client.call("SetSourceFilterEnabled", {
          sourceName,
          filterName: action.filterName,
          filterEnabled: action.enabled,
        }),
      )
    }
    if (!source.isText) throw new ObsTargetChanged()
    return rpc(
      this.client.call("SetInputSettings", {
        inputName: sourceName,
        inputSettings: { text: action.text },
        overlay: true,
      }),
    )
  }
}
