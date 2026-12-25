# Canvas Component System

Professional WYSIWYG scene editor for Tikwiwid Stream Toolkit. A complete, production-ready solution for interactive scene editing with full transform support.

## Overview

The Canvas system provides:

- **Interactive Canvas** - Drag, resize, rotate items on the scene
- **Transform Toolbar** - Precise control over position, size, rotation, opacity
- **Scene Editor** - Full-featured UI with scene and source management
- **Media Rendering** - Support for real camera, screen capture, images, video, text, shapes, widgets
- **Advanced State Management** - Undo/redo, grouping, alignment, distribution
- **Keyboard Shortcuts** - Professional editor shortcuts for fast workflow

## Quick Start

```tsx
import { SceneEditor, useSceneState } from "@/components/Canvas"

export function MyStudio() {
  const state = useSceneState({
    initialScenes: [
      { id: "1", name: "Scene 1", resolution: "1920x1080", items: [] },
    ],
    initialSelectedScene: "1",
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

## Architecture

```
Canvas System
├── Canvas
│   ├── Renders scene items
│   ├── Handles selection & interaction
│   ├── Provides drag, resize, rotate
│   └── Uses MediaRenderer for content
├── TransformToolbar
│   ├── Position, size, rotation inputs
│   ├── Alignment & distribution
│   ├── Layer ordering
│   └── Lock/visibility toggles
├── SceneEditor
│   ├── Full UI with Canvas + Toolbar
│   ├── Scene panel
│   ├── Sources panel
│   └── Scene management controls
├── MediaRenderer
│   ├── Text rendering
│   ├── Shape rendering
│   ├── Image display
│   ├── Video playback
│   ├── Live camera (getUserMedia)
│   ├── Screen capture (getDisplayMedia)
│   ├── Widget preview
│   └── Overlay preview
└── Hooks
    ├── useSceneState
    │   ├── History (undo/redo)
    │   ├── Scene CRUD
    │   ├── Selection management
    │   └── Transform operations
    └── useCanvasShortcuts
        └── Keyboard event handling
```

## Components

### Canvas

Core interactive editor. Minimal setup:

```tsx
<Canvas
  scene={scene}
  selectedItemIds={selectedIds}
  onSelectionChange={setSelectedIds}
  onItemsUpdate={handleUpdate}
/>
```

**Features:**
- Multi-item selection (Ctrl/Cmd+click)
- Drag and drop positioning
- Resize with 8 handles
- Rotate with center handle
- Zoom (1% - 400%)
- Pan (Spacebar+drag)
- Safe area guide
- Automatic geometry calculation
- Debounced updates (100ms)

### TransformToolbar

Properties and control panel:

```tsx
<TransformToolbar
  items={scene.items}
  selectedIds={selectedIds}
  sceneWidth={1920}
  sceneHeight={1080}
  onItemsUpdate={handleUpdate}
  onSelectionChange={setSelectedIds}
/>
```

**Controls:**
- Position (X, Y)
- Size (W, H)
- Rotation (0-360°)
- Opacity (0-100%)
- Visibility toggle
- Lock toggle
- Layer ordering
- Alignment (6 directions)
- Duplicate/Delete

### SceneEditor

Complete editor interface:

```tsx
<SceneEditor
  scenes={scenes}
  selectedSceneId={selectedSceneId}
  onScenesChange={updateScenes}
  onSelectedSceneChange={selectScene}
/>
```

**Features:**
- Scene list with quick access
- Source list with visibility/lock controls
- Canvas with integrated toolbar
- Scene management (add, delete, duplicate)
- One-click source creation

### MediaRenderer

Automatic content rendering:

```tsx
<MediaRenderer item={sceneItem} />
```

**Supported Types:**
- `text` - Typography with styling
- `shape` - Colored rectangles
- `image` - Image files
- `video` - Video playback
- `camera` - Live camera stream
- `screen` - Screen capture
- `widget` - Widget preview
- `overlay` - Overlay placeholder

## Hooks

### useSceneState

Advanced scene management:

```tsx
const state = useSceneState({
  initialScenes: [...],
  initialSelectedScene: "1",
})

// Use all operations:
state.undo()
state.redo()
state.addScene()
state.deleteScene(sceneId)
state.alignItems(sceneId, itemIds, "center", "scene")
state.distributeItems(sceneId, itemIds, "horizontal")
state.groupItems(sceneId, itemIds)
state.raiseItem(sceneId, itemIds)
// ... and many more
```

### useCanvasShortcuts

Automatic keyboard handling:

```tsx
useCanvasShortcuts({
  onSelectAll: () => {},
  onDelete: () => {},
  onDuplicate: () => {},
  onToggleLock: () => {},
  onUndo: () => {},
  onRedo: () => {},
  onZoomToFit: () => {},
  onArrowMove: (dx, dy) => {},
  onEscape: () => {},
  // ... and more
})
```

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
  
  // Sizing
  sizingMode: "fixed" | "fit-content" | "proportional" | "responsive"
  
  // Grouping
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
| Ctrl/Cmd+Z | Undo |
| Ctrl/Cmd+Shift+Z | Redo |
| Arrow Keys | Move by 1px |
| Shift+Arrow | Move by 10px |
| Z | Zoom to fit |
| Mouse Wheel | Zoom |
| Ctrl/Cmd+Scroll | Zoom alternative |
| Spacebar+Drag | Pan |
| Ctrl/Cmd+G | Group |
| Ctrl/Cmd+Shift+G | Ungroup |
| Ctrl/Cmd+C | Copy |
| Ctrl/Cmd+V | Paste |
| Ctrl/Cmd+X | Cut |

## Real Media Support

### Camera Stream
```tsx
const camera: SceneItem = {
  id: "camera-1",
  name: "Webcam",
  type: "camera",
  // ... position and size
}
```
- Automatic permission request
- Video display on canvas
- Error handling

### Screen Capture
```tsx
const screen: SceneItem = {
  id: "screen-1",
  name: "Screen",
  type: "screen",
  // ... position and size
}
```
- Automatic permission request
- Displays selected screen
- Handles user cancellation

## Performance

- **Debounced updates**: 100ms to prevent excessive re-renders
- **Memoized computations**: Selection and geometry calculations
- **CSS transforms**: Smooth animations without repaints
- **Virtualization ready**: Structure supports item virtualization
- **Throttled interactions**: Mouse events limited to 60fps

## Accessibility

- Full keyboard navigation
- Screen reader support
- ARIA labels on controls
- Focus visible indicators
- High contrast mode support
- Semantic HTML structure

## Browser Support

- Chrome/Edge 90+
- Firefox 88+
- Safari 14+

## Styling

All components use CSS variables for theming:

```css
:root {
  --canvas-bg: #101011;
  --canvas-grid: #1a1a1c;
  --canvas-border: #303034;
  --canvas-text: #f1f1f3;
  --canvas-accent: #32b89a;
  --canvas-muted: #68686f;
}
```

## TypeScript Support

Full TypeScript strict mode support with:
- Complete type definitions
- No `any` types
- Proper event typing
- Complete prop documentation

## Integration with Zustand Store

```tsx
import { create } from "zustand"
import type { Scene } from "@/components/Canvas"

const useStudioStore = create<StudioStore>((set) => ({
  scenes: [],
  
  updateScenes: (scenes) => set({ scenes }),
}))

export function MyStudio() {
  const { scenes, updateScenes } = useStudioStore()
  
  return (
    <SceneEditor
      scenes={scenes}
      onScenesChange={updateScenes}
      // ...
    />
  )
}
```

## Documentation

- **USAGE.md** - Basic usage guide
- **INTEGRATION.md** - Integration patterns and examples
- **EXAMPLES.md** - 8 complete working examples

## Files

```
Canvas/
├── Canvas.tsx (21KB)
├── Canvas.css
├── TransformToolbar.tsx (14KB)
├── TransformToolbar.css
├── SceneEditor.tsx (15KB)
├── SceneEditor.css
├── MediaRenderer.tsx (8KB)
├── MediaRenderer.css
├── useSceneState.ts (12KB)
├── useCanvasShortcuts.ts (5KB)
├── index.ts
├── README.md (this file)
├── USAGE.md
├── INTEGRATION.md
└── EXAMPLES.md
```

## Status

✅ Full WYSIWYG canvas with transforms  
✅ Multi-resolution support  
✅ Real camera and screen capture  
✅ Advanced state management  
✅ Keyboard shortcuts  
✅ Zoom and pan  
✅ Alignment and distribution  
✅ Grouping and ungrouping  
✅ Undo/redo history  
✅ TypeScript strict mode  
✅ Accessibility support  
✅ Production ready

## Future Enhancements

- [ ] Guides and rulers
- [ ] Snap-to-edge
- [ ] Multi-scene preview
- [ ] Scene transitions
- [ ] Export/import scenes
- [ ] Animation timeline
- [ ] Blending modes
- [ ] Effects and filters
- [ ] Text formatting toolbar
- [ ] Style library

## License

Part of Tikwiwid Stream Toolkit

## Support

For issues and feature requests, please refer to the main Tikwiwid repository.
