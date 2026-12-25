# Canvas Component - Examples

## Example 1: Minimal Canvas

```tsx
import { Canvas, type Scene } from "@/components/Canvas"
import { useState } from "react"

export function MinimalCanvas() {
  const [selectedIds, setSelectedIds] = useState<string[]>([])

  const scene: Scene = {
    id: "1",
    name: "Main",
    resolution: "1920x1080",
    items: [
      {
        id: "text-1",
        name: "Title",
        type: "text",
        x: 100,
        y: 50,
        width: 400,
        height: 100,
        rotation: 0,
        opacity: 100,
        visible: true,
        locked: false,
        text: "Welcome",
        fontSize: 48,
        fontFamily: "Inter",
        color: "#ffffff",
        sizingMode: "fixed",
      },
    ],
  }

  return (
    <Canvas
      scene={scene}
      selectedItemIds={selectedIds}
      onSelectionChange={setSelectedIds}
      onItemsUpdate={() => {}}
    />
  )
}
```

## Example 2: Editor with State Management

```tsx
import { SceneEditor, useSceneState, type Scene } from "@/components/Canvas"

export function EditorWithState() {
  const state = useSceneState({
    initialScenes: [
      {
        id: "1",
        name: "Scene 1",
        resolution: "1920x1080",
        items: [],
      },
    ],
    initialSelectedScene: "1",
  })

  return (
    <div style={{ display: "flex", height: "100vh" }}>
      <div style={{ flex: 1 }}>
        <SceneEditor
          scenes={state.scenes}
          selectedSceneId={state.selectedSceneId}
          onScenesChange={state.updateScenes}
          onSelectedSceneChange={state.setSelectedSceneId}
        />
      </div>

      {/* Debug panel */}
      <div style={{ width: "250px", padding: "12px", overflowY: "auto" }}>
        <h3>Debug Info</h3>
        <p>Scene: {state.currentScene?.name}</p>
        <p>Items: {state.currentScene?.items.length}</p>
        <p>Selected: {state.selectedItemIds.length}</p>
        <button onClick={state.undo} disabled={!state.canUndo}>
          Undo
        </button>
        <button onClick={state.redo} disabled={!state.canRedo}>
          Redo
        </button>
      </div>
    </div>
  )
}
```

## Example 3: Editor with Shortcuts

```tsx
import { SceneEditor, useCanvasShortcuts, useSceneState } from "@/components/Canvas"

export function EditorWithShortcuts() {
  const state = useSceneState({
    initialScenes: [
      {
        id: "1",
        name: "Scene 1",
        resolution: "1920x1080",
        items: [],
      },
    ],
    initialSelectedScene: "1",
  })

  useCanvasShortcuts({
    onSelectAll: () => state.selectAllItems(),
    onDelete: () => {
      if (state.currentScene) {
        state.deleteItems(state.currentScene.id, state.selectedItemIds)
      }
    },
    onDuplicate: () => {
      if (state.currentScene) {
        state.duplicateItems(state.currentScene.id, state.selectedItemIds)
      }
    },
    onToggleLock: () => {
      if (state.currentScene) {
        const allLocked = state.selectedItemIds.every(id =>
          state.currentScene?.items.find(item => item.id === id)?.locked
        )
        state.setItemLock(state.currentScene.id, state.selectedItemIds, !allLocked)
      }
    },
    onUndo: state.undo,
    onRedo: state.redo,
    onEscape: () => state.selectItems([]),
  })

  return (
    <SceneEditor
      scenes={state.scenes}
      selectedSceneId={state.selectedSceneId}
      onScenesChange={state.updateScenes}
      onSelectedSceneChange={state.setSelectedSceneId}
    />
  )
}
```

## Example 4: Camera and Screen Integration

```tsx
import { Canvas, type Scene, type SceneItem } from "@/components/Canvas"
import { useState } from "react"

export function CameraAndScreenEditor() {
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const [scene, setScene] = useState<Scene>({
    id: "1",
    name: "Stream Scene",
    resolution: "1920x1080",
    items: [],
  })

  const addCamera = () => {
    const camera: SceneItem = {
      id: crypto.randomUUID(),
      name: "Webcam",
      type: "camera",
      x: 0,
      y: 0,
      width: 1920,
      height: 1080,
      rotation: 0,
      opacity: 100,
      visible: true,
      locked: false,
      sizingMode: "fixed",
    }
    setScene(s => ({
      ...s,
      items: [...s.items, camera],
    }))
  }

  const addScreenCapture = () => {
    const screen: SceneItem = {
      id: crypto.randomUUID(),
      name: "Screen",
      type: "screen",
      x: 100,
      y: 100,
      width: 1280,
      height: 720,
      rotation: 0,
      opacity: 100,
      visible: true,
      locked: false,
      sizingMode: "fixed",
    }
    setScene(s => ({
      ...s,
      items: [...s.items, screen],
    }))
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", height: "100vh" }}>
      <div style={{ display: "flex", gap: "8px", padding: "12px" }}>
        <button onClick={addCamera}>Add Camera</button>
        <button onClick={addScreenCapture}>Add Screen</button>
      </div>

      <div style={{ flex: 1 }}>
        <Canvas
          scene={scene}
          selectedItemIds={selectedIds}
          onSelectionChange={setSelectedIds}
          onItemsUpdate={(items) =>
            setScene(s => ({ ...s, items }))
          }
        />
      </div>
    </div>
  )
}
```

## Example 5: Alignment and Distribution

```tsx
import { SceneEditor, useSceneState, type Scene } from "@/components/Canvas"
import { useState } from "react"

export function AlignmentEditor() {
  const state = useSceneState({
    initialScenes: [
      {
        id: "1",
        name: "Scene 1",
        resolution: "1920x1080",
        items: [
          {
            id: "1",
            name: "Box 1",
            type: "shape",
            x: 100,
            y: 100,
            width: 100,
            height: 100,
            rotation: 0,
            opacity: 100,
            visible: true,
            locked: false,
            color: "#ff0000",
            sizingMode: "fixed",
          },
          {
            id: "2",
            name: "Box 2",
            type: "shape",
            x: 300,
            y: 200,
            width: 100,
            height: 100,
            rotation: 0,
            opacity: 100,
            visible: true,
            locked: false,
            color: "#00ff00",
            sizingMode: "fixed",
          },
          {
            id: "3",
            name: "Box 3",
            type: "shape",
            x: 500,
            y: 50,
            width: 100,
            height: 100,
            rotation: 0,
            opacity: 100,
            visible: true,
            locked: false,
            color: "#0000ff",
            sizingMode: "fixed",
          },
        ],
      },
    ],
    initialSelectedScene: "1",
  })

  const [alignmentRef, setAlignmentRef] = useState<"selection" | "scene">("selection")

  const alignmentTools = [
    { label: "Left", fn: () => state.alignItems(state.selectedSceneId, state.selectedItemIds, "left", alignmentRef) },
    { label: "Center", fn: () => state.alignItems(state.selectedSceneId, state.selectedItemIds, "center", alignmentRef) },
    { label: "Right", fn: () => state.alignItems(state.selectedSceneId, state.selectedItemIds, "right", alignmentRef) },
    { label: "Top", fn: () => state.alignItems(state.selectedSceneId, state.selectedItemIds, "top", alignmentRef) },
    { label: "Middle", fn: () => state.alignItems(state.selectedSceneId, state.selectedItemIds, "middle", alignmentRef) },
    { label: "Bottom", fn: () => state.alignItems(state.selectedSceneId, state.selectedItemIds, "bottom", alignmentRef) },
  ]

  return (
    <div style={{ display: "flex", height: "100vh" }}>
      <div style={{ flex: 1 }}>
        <SceneEditor
          scenes={state.scenes}
          selectedSceneId={state.selectedSceneId}
          onScenesChange={state.updateScenes}
          onSelectedSceneChange={state.setSelectedSceneId}
        />
      </div>

      {/* Controls */}
      <div style={{ width: "250px", padding: "12px", borderLeft: "1px solid #ccc", overflowY: "auto" }}>
        <h3>Alignment</h3>
        <div>
          <label>
            <input
              type="radio"
              value="selection"
              checked={alignmentRef === "selection"}
              onChange={(e) => setAlignmentRef(e.target.value as "selection")}
            />
            Selection
          </label>
          <label>
            <input
              type="radio"
              value="scene"
              checked={alignmentRef === "scene"}
              onChange={(e) => setAlignmentRef(e.target.value as "scene")}
            />
            Scene
          </label>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: "4px", marginTop: "12px" }}>
          {alignmentTools.map((tool) => (
            <button
              key={tool.label}
              onClick={tool.fn}
              disabled={state.selectedItemIds.length < 2}
            >
              {tool.label}
            </button>
          ))}
        </div>

        <h3 style={{ marginTop: "16px" }}>Distribution</h3>
        <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
          <button
            onClick={() =>
              state.distributeItems(state.selectedSceneId, state.selectedItemIds, "horizontal")
            }
            disabled={state.selectedItemIds.length < 2}
          >
            Distribute Horizontally
          </button>
          <button
            onClick={() =>
              state.distributeItems(state.selectedSceneId, state.selectedItemIds, "vertical")
            }
            disabled={state.selectedItemIds.length < 2}
          >
            Distribute Vertically
          </button>
        </div>
      </div>
    </div>
  )
}
```

## Example 6: Grouping

```tsx
import { SceneEditor, useSceneState } from "@/components/Canvas"

export function GroupingEditor() {
  const state = useSceneState({
    initialScenes: [
      {
        id: "1",
        name: "Scene 1",
        resolution: "1920x1080",
        items: [],
      },
    ],
    initialSelectedScene: "1",
  })

  const handleGroup = () => {
    if (state.selectedItemIds.length < 2) return
    state.groupItems(state.selectedSceneId, state.selectedItemIds)
  }

  const handleUngroup = () => {
    state.ungroupItems(state.selectedSceneId, state.selectedItemIds)
  }

  return (
    <div style={{ display: "flex", height: "100vh" }}>
      <div style={{ flex: 1 }}>
        <SceneEditor
          scenes={state.scenes}
          selectedSceneId={state.selectedSceneId}
          onScenesChange={state.updateScenes}
          onSelectedSceneChange={state.setSelectedSceneId}
        />
      </div>

      <div style={{ width: "250px", padding: "12px", borderLeft: "1px solid #ccc" }}>
        <h3>Grouping</h3>
        <button onClick={handleGroup} disabled={state.selectedItemIds.length < 2}>
          Group ({state.selectedItemIds.length})
        </button>
        <button onClick={handleUngroup} disabled={state.selectedItemIds.length === 0}>
          Ungroup
        </button>
      </div>
    </div>
  )
}
```

## Example 7: Layering

```tsx
import { SceneEditor, useSceneState } from "@/components/Canvas"

export function LayeringEditor() {
  const state = useSceneState({
    initialScenes: [
      {
        id: "1",
        name: "Scene 1",
        resolution: "1920x1080",
        items: [],
      },
    ],
    initialSelectedScene: "1",
  })

  return (
    <div style={{ display: "flex", height: "100vh" }}>
      <div style={{ flex: 1 }}>
        <SceneEditor
          scenes={state.scenes}
          selectedSceneId={state.selectedSceneId}
          onScenesChange={state.updateScenes}
          onSelectedSceneChange={state.setSelectedSceneId}
        />
      </div>

      <div style={{ width: "250px", padding: "12px", borderLeft: "1px solid #ccc" }}>
        <h3>Layer Order</h3>
        <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
          <button onClick={() => state.raiseToTop(state.selectedSceneId, state.selectedItemIds)}>
            Bring to Front
          </button>
          <button onClick={() => state.raiseItem(state.selectedSceneId, state.selectedItemIds)}>
            Raise
          </button>
          <button onClick={() => state.lowerItem(state.selectedSceneId, state.selectedItemIds)}>
            Lower
          </button>
          <button onClick={() => state.lowerToBottom(state.selectedSceneId, state.selectedItemIds)}>
            Send to Back
          </button>
        </div>
      </div>
    </div>
  )
}
```

## Example 8: History and Undo/Redo

```tsx
import { SceneEditor, useSceneState } from "@/components/Canvas"

export function HistoryEditor() {
  const state = useSceneState({
    initialScenes: [
      {
        id: "1",
        name: "Scene 1",
        resolution: "1920x1080",
        items: [],
      },
    ],
    initialSelectedScene: "1",
  })

  return (
    <div style={{ display: "flex", height: "100vh" }}>
      <div style={{ flex: 1 }}>
        <SceneEditor
          scenes={state.scenes}
          selectedSceneId={state.selectedSceneId}
          onScenesChange={state.updateScenes}
          onSelectedSceneChange={state.setSelectedSceneId}
        />
      </div>

      <div style={{ width: "250px", padding: "12px", borderLeft: "1px solid #ccc" }}>
        <h3>History</h3>
        <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
          <button onClick={state.undo} disabled={!state.canUndo}>
            ↶ Undo (Ctrl+Z)
          </button>
          <button onClick={state.redo} disabled={!state.canRedo}>
            ↷ Redo (Ctrl+Shift+Z)
          </button>
        </div>
      </div>
    </div>
  )
}
```

## Running the Examples

Each example can be run independently. They all follow the same pattern:

1. Create state using `useSceneState` hook
2. Optionally add shortcuts using `useCanvasShortcuts`
3. Render `SceneEditor` or `Canvas` with the state
4. Add custom UI/controls as needed

## Tips

- Always initialize with at least one scene
- Use `useSceneState` for complex operations
- Use `useCanvasShortcuts` to automatically handle keyboard input
- Scenes are immutable - always use the provided update functions
- History is limited to 50 states to prevent memory issues
