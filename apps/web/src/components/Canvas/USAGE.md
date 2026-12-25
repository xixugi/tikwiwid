# Canvas Component - Usage Guide

## Overview

The Canvas component is a professional WYSIWYG (What You See Is What You Get) scene editor for Tikwiwid Stream Toolkit. It provides interactive editing capabilities for scene items including dragging, resizing, rotating, cropping, and multi-selection.

## Features

### Core Interaction
- **Selection**: Click to select, Ctrl/Cmd+click for multi-select
- **Dragging**: Smooth, pixel-snapped drag-and-drop for positioned items
- **Resizing**: 8-point resize handles (corners + midpoints)
- **Rotating**: Center rotation handle with degree display
- **Multi-select**: Select multiple items and transform them together
- **Keyboard shortcuts**: Delete, Duplicate, Lock, Select All, Zoom to Fit

### Transform Toolbar
- Position (X, Y) inputs
- Size (W, H) inputs
- Rotation (degrees) input
- Opacity (0-100%) slider
- Lock/Unlock toggle
- Visibility toggle
- Layer ordering (up, down, top, bottom)
- Alignment (left, center, right, top, middle, bottom)
- Snap-to-grid support

### Zoom & Pan
- Mouse wheel to zoom (1% - 400%)
- Ctrl/Cmd+scroll alternative
- Spacebar+drag to pan
- Zoom level display
- Fit to view (Z key)

### Supported Scene Resolutions
- 1920x1080 (Full HD landscape)
- 1080x1920 (Portrait/mobile)
- 1280x720 (HD landscape)
- Custom dimensions

## Usage Example

```tsx
import { Canvas, TransformToolbar, type Scene, type SceneItem } from "@/components/Canvas"

function MyStudio() {
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  
  const [scene, setScene] = useState<Scene>({
    id: "scene-1",
    name: "Main Scene",
    resolution: "1920x1080",
    items: [
      {
        id: "item-1",
        name: "Title Text",
        type: "text",
        x: 100,
        y: 50,
        width: 400,
        height: 100,
        rotation: 0,
        opacity: 100,
        visible: true,
        locked: false,
        text: "Welcome to Tikwiwid",
        fontSize: 48,
        fontFamily: "Inter",
        color: "#ffffff",
        sizingMode: "fixed",
      },
      {
        id: "item-2",
        name: "Background Shape",
        type: "shape",
        x: 0,
        y: 0,
        width: 1920,
        height: 1080,
        rotation: 0,
        opacity: 100,
        visible: true,
        locked: true,
        color: "#1a1a2e",
        sizingMode: "fixed",
      },
    ],
  })
  
  const handleItemsUpdate = (updatedItems: SceneItem[]) => {
    setScene(prev => ({
      ...prev,
      items: updatedItems,
    }))
  }
  
  return (
    <div style={{ display: "flex", height: "100vh" }}>
      <div style={{ flex: 1 }}>
        <Canvas
          scene={scene}
          selectedItemIds={selectedIds}
          onSelectionChange={setSelectedIds}
          onItemsUpdate={handleItemsUpdate}
          safeAreaVisible={true}
          snapToGrid={false}
        />
      </div>
      
      <TransformToolbar
        items={scene.items}
        selectedIds={selectedIds}
        sceneWidth={1920}
        sceneHeight={1080}
        onItemsUpdate={handleItemsUpdate}
        onSelectionChange={setSelectedIds}
      />
    </div>
  )
}
```

## Keyboard Shortcuts

| Shortcut | Action |
|----------|--------|
| Click | Select item |
| Ctrl/Cmd+Click | Multi-select |
| Escape | Deselect all |
| Delete | Remove selected items |
| Ctrl/Cmd+D | Duplicate selected |
| Ctrl/Cmd+L | Toggle lock on selected |
| Ctrl/Cmd+A | Select all items |
| Arrow Keys | Move by 1px |
| Shift+Arrow | Move by 10px |
| Z | Zoom to fit |
| Mouse Wheel | Zoom in/out |
| Ctrl/Cmd+Scroll | Alternative zoom |
| Spacebar+Drag | Pan canvas |

## Scene Item Types

### Text
```tsx
{
  type: "text",
  text: "Your text here",
  fontSize: 24,
  fontFamily: "Inter",
  color: "#ffffff",
}
```

### Shape
```tsx
{
  type: "shape",
  color: "#666666",
}
```

### Image
```tsx
{
  type: "image",
  imageUrl: "https://example.com/image.png",
}
```

### Video
```tsx
{
  type: "video",
  videoUrl: "https://example.com/video.mp4",
}
```

### Widget
```tsx
{
  type: "widget",
  widgetKind: "chat" | "donation-goal" | "viewer-count" | etc,
}
```

### Camera / Screen / Overlay
```tsx
{
  type: "camera" | "screen" | "overlay",
}
```

## Sizing Modes

- **fixed**: Static size, no scaling
- **fit-content**: Scale to fit content
- **proportional**: Maintain aspect ratio when resizing
- **responsive**: Scale with scene resolution

## Geometry Model

The Canvas uses a unified geometry model for all operations:

1. **Logical coordinates**: Scene items are stored in scene pixels (e.g., 1920x1080)
2. **Preview scale**: Automatically calculated based on container size
3. **Screen coordinates**: Converted on-the-fly for mouse interactions
4. **Transform rendering**: CSS transforms for smooth performance

## Performance Considerations

- **Debounced updates**: 100ms debounce to reduce store thrashing
- **Memoized computations**: Selection and geometry calculations are memoized
- **CSS transforms**: Used for smooth animations and interactions
- **Virtualization ready**: Structure supports item virtualization for large scenes

## Styling

The Canvas component uses CSS variables for theming. Customize colors by overriding these variables:

```css
:root {
  --canvas-bg: #101011;
  --canvas-grid: #1a1a1c;
  --canvas-border: #303034;
  --canvas-text: #f1f1f3;
  --canvas-accent: #32b89a;
  --canvas-muted: #68686f;
  --canvas-safe-area: rgba(50, 184, 154, 0.08);
}
```

## Browser Support

- Chrome/Edge 90+
- Firefox 88+
- Safari 14+

## Accessibility

- Full keyboard navigation
- Screen reader support for selected items
- High contrast mode support
- Focus visible indicators
- ARIA labels on controls

## API Reference

### Canvas Props

```tsx
interface CanvasProps {
  // The scene data
  scene: Scene
  
  // Currently selected item IDs
  selectedItemIds: string[]
  
  // Callback when selection changes
  onSelectionChange: (ids: string[]) => void
  
  // Callback when items are updated
  onItemsUpdate: (items: SceneItem[]) => void
  
  // Show safe area guide (default: true)
  safeAreaVisible?: boolean
  
  // Enable snap-to-grid (default: false)
  snapToGrid?: boolean
}
```

### TransformToolbar Props

```tsx
interface TransformToolbarProps {
  // All scene items
  items: SceneItem[]
  
  // Currently selected item IDs
  selectedIds: string[]
  
  // Scene width for alignment reference
  sceneWidth: number
  
  // Scene height for alignment reference
  sceneHeight: number
  
  // Callback when items are updated
  onItemsUpdate: (items: SceneItem[]) => void
  
  // Callback when selection changes
  onSelectionChange: (ids: string[]) => void
}
```

## Type Definitions

```tsx
export type SceneResolution = "1920x1080" | "1080x1920" | "1280x720" | "custom"

export interface SceneItem {
  id: string
  name: string
  type: "text" | "shape" | "image" | "video" | "widget" | "camera" | "screen" | "overlay"
  x: number
  y: number
  width: number
  height: number
  rotation: number
  opacity: number
  visible: boolean
  locked: boolean
  text?: string
  fontSize?: number
  fontFamily?: string
  color?: string
  imageUrl?: string
  videoUrl?: string
  widgetKind?: string
  sizingMode: "fixed" | "fit-content" | "proportional" | "responsive"
  groupId?: string
}

export interface Scene {
  id: string
  name: string
  resolution: SceneResolution
  items: SceneItem[]
}
```

## Troubleshooting

### Items not appearing
- Ensure items have positive width/height
- Check if items are outside scene bounds
- Verify `visible` is `true`

### Selection not working
- Ensure items are not locked
- Check if canvas is receiving mouse events
- Verify `onSelectionChange` callback is properly connected

### Zoom not working
- Ensure Ctrl/Cmd key is pressed with mouse wheel
- Check if container has proper dimensions
- Verify no CSS overflow restrictions

### Performance issues
- Reduce number of visible items
- Use `snapToGrid` only when needed
- Consider virtualizing large item lists

## Future Enhancements

- Undo/redo history
- Grouping and ungrouping items
- Crop mode with handles
- Animation timeline support
- Real-time media rendering (camera, screen, video)
- Widget rendering in preview
