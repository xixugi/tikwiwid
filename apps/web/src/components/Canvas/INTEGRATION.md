# Canvas Component - Integration Guide

## Overview

The Canvas component system provides a complete WYSIWYG scene editor for Tikwiwid Stream Toolkit. It consists of three main components:

1. **Canvas** - Interactive scene editor with transforms
2. **TransformToolbar** - Transform controls and properties panel
3. **SceneEditor** - Full-featured editor with scene management
4. **MediaRenderer** - Renders different scene item types (text, shapes, images, videos, camera, screen)

## Component Architecture

```
SceneEditor
├── Canvas
├── TransformToolbar
└── Scene Panel & Sources Panel
```

## QuickStart

### Basic Canvas Usage

```tsx
import { Canvas, type Scene } from "@/components/Canvas"
import { useState } from "react"

function MyEditor() {
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  
  const [scene, setScene] = useState<Scene>({
    id: "1",
    name: "Main",
    resolution: "1920x1080",
    items: [],
  })
  
  return (
    <Canvas
      scene={scene}
      selectedItemIds={selectedIds}
      onSelectionChange={setSelectedIds}
      onItemsUpdate={(items) => setScene(s => ({ ...s, items }))}
    />
  )
}
```

### Full Editor with All Controls

```tsx
import { SceneEditor, type Scene } from "@/components/Canvas"
import { useState } from "react"

function MyStudio() {
  const [scenes, setScenes] = useState<Scene[]>([
    {
      id: "1",
      name: "Scene 1",
      resolution: "1920x1080",
      items: [],
    },
  ])
  
  const [selectedSceneId, setSelectedSceneId] = useState("1")
  
  return (
    <SceneEditor
      scenes={scenes}
      selectedSceneId={selectedSceneId}
      onScenesChange={setScenes}
      onSelectedSceneChange={setSelectedSceneId}
    />
  )
}
```

## Component Details

### Canvas

The core interactive editor. Handles:
- Item selection and multi-selection
- Dragging and positioning
- Resizing with 8 handles
- Rotating with center handle
- Zoom and pan
- Keyboard shortcuts
- Rendering via MediaRenderer

**Props:**
- `scene` - Scene data
- `selectedItemIds` - Array of selected item IDs
- `onSelectionChange` - Selection callback
- `onItemsUpdate` - Items update callback
- `safeAreaVisible` - Show safe area guide (default: true)
- `snapToGrid` - Enable grid snapping (default: false)

### TransformToolbar

Properties and transform controls. Provides:
- Position inputs (X, Y)
- Size inputs (W, H)
- Rotation input (degrees)
- Opacity slider
- Lock/Visibility toggles
- Layer ordering
- Alignment tools
- Duplicate/Delete actions

**Props:**
- `items` - All scene items
- `selectedIds` - Selected item IDs
- `sceneWidth` - Scene width for alignment
- `sceneHeight` - Scene height for alignment
- `onItemsUpdate` - Items update callback
- `onSelectionChange` - Selection callback

### SceneEditor

Complete editor UI. Provides:
- Scene management (add, delete, duplicate)
- Source management
- Canvas integration
- Transform toolbar
- Scene and source panels
- Keyboard shortcuts

**Props:**
- `scenes` - Array of scenes
- `selectedSceneId` - Currently active scene
- `onScenesChange` - Scenes update callback
- `onSelectedSceneChange` - Scene selection callback
- `onAddSource` - Optional source add handler

### MediaRenderer

Renders scene item content. Supports:
- **Text** - Typography with custom styling
- **Shape** - Colored rectangles
- **Image** - Image rendering with error handling
- **Video** - Video playback
- **Camera** - Live camera via getUserMedia
- **Screen** - Screen capture via getDisplayMedia
- **Widget** - Widget preview
- **Overlay** - Overlay preview

**Props:**
- `item` - SceneItem to render

## Data Models

### Scene
```tsx
interface Scene {
  id: string
  name: string
  resolution: "1920x1080" | "1080x1920" | "1280x720" | "custom"
  items: SceneItem[]
}
```

### SceneItem
```tsx
interface SceneItem {
  id: string
  name: string
  type: "text" | "shape" | "image" | "video" | "widget" | "camera" | "screen" | "overlay"
  
  // Transform
  x: number
  y: number
  width: number
  height: number
  rotation: number
  opacity: number
  
  // State
  visible: boolean
  locked: boolean
  
  // Type-specific
  text?: string
  fontSize?: number
  fontFamily?: string
  color?: string
  imageUrl?: string
  videoUrl?: string
  widgetKind?: string
  
  // Sizing modes
  sizingMode: "fixed" | "fit-content" | "proportional" | "responsive"
  
  // Group
  groupId?: string
}
```

## Keyboard Shortcuts

| Shortcut | Action |
|----------|--------|
| Click | Select |
| Ctrl/Cmd+Click | Multi-select |
| Escape | Deselect |
| Delete | Remove selected |
| Ctrl/Cmd+D | Duplicate |
| Ctrl/Cmd+L | Toggle lock |
| Ctrl/Cmd+A | Select all |
| Arrow keys | Move by 1px |
| Shift+Arrow | Move by 10px |
| Z | Zoom to fit |
| Mouse wheel | Zoom |
| Ctrl/Cmd+Scroll | Zoom |
| Spacebar+Drag | Pan |

## Integration with Studio

### Integration Pattern

```tsx
import { SceneEditor, type Scene } from "@/components/Canvas"
import { useStudioStore } from "@/store/studio"

function StudioPage() {
  const { scenes, selectedSceneId, updateScenes, selectScene } = useStudioStore()
  
  return (
    <SceneEditor
      scenes={scenes}
      selectedSceneId={selectedSceneId}
      onScenesChange={updateScenes}
      onSelectedSceneChange={selectScene}
    />
  )
}
```

### Store Integration Example

```tsx
import { create } from "zustand"
import type { Scene } from "@/components/Canvas"

interface StudioStore {
  scenes: Scene[]
  selectedSceneId: string
  updateScenes: (scenes: Scene[]) => void
  selectScene: (id: string) => void
  updateSceneItems: (sceneId: string, items: SceneItem[]) => void
}

export const useStudioStore = create<StudioStore>((set) => ({
  scenes: [],
  selectedSceneId: "",
  
  updateScenes: (scenes) => set({ scenes }),
  
  selectScene: (id) => set({ selectedSceneId: id }),
  
  updateSceneItems: (sceneId, items) =>
    set((state) => ({
      scenes: state.scenes.map((scene) =>
        scene.id === sceneId ? { ...scene, items } : scene
      ),
    })),
}))
```

## Real Media Support

### Camera Stream

```tsx
const item: SceneItem = {
  id: "camera-1",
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
```

The MediaRenderer will automatically:
1. Request camera permissions
2. Start the camera stream
3. Display video in the canvas
4. Handle errors gracefully

### Screen Capture

```tsx
const item: SceneItem = {
  id: "screen-1",
  name: "Screen Share",
  type: "screen",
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
```

The MediaRenderer will:
1. Request screen sharing permissions
2. Display the selected screen
3. Handle user cancellation
4. Show error message if unavailable

## Styling

All components use CSS variables for theming. Override in your styles:

```css
:root {
  --canvas-bg: #101011;
  --canvas-grid: #1a1a1c;
  --canvas-border: #303034;
  --canvas-text: #f1f1f3;
  --canvas-accent: #32b89a;
  --canvas-muted: #68686f;
  
  --toolbar-bg: #1a1a1c;
  --toolbar-border: #303034;
  --toolbar-accent: #32b89a;
  
  --editor-bg: #101011;
  --editor-panel-bg: #1a1a1c;
  --editor-border: #303034;
  --editor-accent: #32b89a;
}
```

## Performance Tips

1. **Use memoization** for scene data:
   ```tsx
   const scene = useMemo(() => scenes.find(s => s.id === id), [scenes, id])
   ```

2. **Debounce updates** when syncing to store:
   ```tsx
   const debouncedUpdate = useDeferredValue(scene)
   ```

3. **Virtualize large item lists** (future enhancement)

4. **Disable safe area** when not needed:
   ```tsx
   <Canvas safeAreaVisible={false} />
   ```

## Accessibility

- Full keyboard navigation
- Screen reader support
- ARIA labels on controls
- Focus visible indicators
- High contrast mode support

## Browser Support

- Chrome/Edge 90+
- Firefox 88+
- Safari 14+

## Permissions Required

For real media support:
- Camera: `camera` permission
- Screen: `display-capture` permission

## Troubleshooting

### Camera not working
- Check browser permissions
- Ensure HTTPS (required for getUserMedia)
- Verify camera is not in use by another app

### Screen capture not working
- User may have denied permission
- Some browsers require HTTPS
- Check if getDisplayMedia is supported

### Selection not working
- Verify items are not locked
- Check if canvas has focus
- Ensure onSelectionChange callback is connected

### Performance issues
- Reduce number of items
- Disable safe area guide
- Use snapToGrid sparingly
- Consider virtualizing large lists

## Future Enhancements

- [ ] Undo/redo history
- [ ] Grouping/ungrouping
- [ ] Crop mode
- [ ] Animation timeline
- [ ] Real-time widget preview
- [ ] Guides and rulers
- [ ] Snap-to-edge
- [ ] Multi-scene preview
- [ ] Scene transitions
- [ ] Export/import scenes
