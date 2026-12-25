# Tikwiwid Centralized Workspace Architecture Design

**Document Status:** Final Design  
**Last Updated:** December 24, 2024  
**Author:** System Design  
**Revision:** 1.0

---

## 1. Architecture Overview

This design establishes a **single source of truth** for all workspace data via a backend-first state management system. The workspace operates on a client-server architecture where the backend maintains all persistent state (scenes, sources, geometry, settings) and the frontend provides real-time UI updates through optimistic rendering and WebSocket synchronization.

The architecture separates three layers:

1. **State Layer:** Backend persistence (PostgreSQL/SQLite + API)
2. **Service Layer:** Backend domain logic (scene management, event pipeline, automation)
3. **UI Layer:** React components with optimistic updates and real-time bindings

The existing backend infrastructure (Drizzle ORM, Hono, event normalization, connectors) is reused and extended. The frontend transitions from local state to backend-driven state with optimistic UI updates.

---

## 2. Architecture Diagram

```
┌─────────────────────────────────────────────────────────────────────────┐
│                        TIKWIWID DESKTOP APPLICATION                     │
├─────────────────────────────────────────────────────────────────────────┤
│                                                                           │
│  ┌────────────────────────── FRONTEND (React) ──────────────────────┐  │
│  │                                                                   │  │
│  │  ┌─────────────────┬─────────────────┬──────────────────────┐  │  │
│  │  │  Studio Layout  │  Scene Editor   │  Properties Panel    │  │  │
│  │  │  (Canvas + UI)  │  (Selection)    │  (Real-time Edit)    │  │  │
│  │  └─────────────────┴─────────────────┴──────────────────────┘  │  │
│  │                             │                                    │  │
│  │  ┌─────────────────────────▼──────────────────────────────┐    │  │
│  │  │  Workspace State Manager (Zustand)                    │    │  │
│  │  │  ├─ scenes: Scene[]                                   │    │  │
│  │  │  ├─ activeSceneId: string                             │    │  │
│  │  │  ├─ sources: SourceDefinition[]                       │    │  │
│  │  │  ├─ widgets: WidgetInstance[]                         │    │  │
│  │  │  ├─ mixer: MixerState                                 │    │  │
│  │  │  └─ ui: UILayout                                      │    │  │
│  │  └─────────────────────────┬──────────────────────────────┘    │  │
│  │                             │                                    │  │
│  │  ┌─────────────────────────▼──────────────────────────────┐    │  │
│  │  │  API Client (Optimistic Updates)                      │    │  │
│  │  │  ├─ /api/scenes CRUD                                  │    │  │
│  │  │  ├─ /api/sources CRUD                                 │    │  │
│  │  │  ├─ /api/widgets CRUD                                 │    │  │
│  │  │  ├─ /api/settings (UI state)                          │    │  │
│  │  │  └─ /ws (Real-time events)                            │    │  │
│  │  └─────────────────────────┬──────────────────────────────┘    │  │
│  │                             │                                    │  │
│  └─────────────────────────────┼────────────────────────────────────┘  │
│                                │ HTTP + WebSocket                       │
├────────────────────────────────┼───────────────────────────────────────┤
│                                │                                        │
│  ┌────────────────────────── BACKEND (Hono/Bun) ──────────────────┐ │
│  │                                                                 │ │
│  │  ┌──────────────────────────────────────────────────────────┐ │ │
│  │  │ API Layer (/api/*)                                       │ │ │
│  │  │ ├─ Scene CRUD: /api/scenes                              │ │ │
│  │  │ ├─ Source CRUD: /api/sources                            │ │ │
│  │  │ ├─ Widget CRUD: /api/widgets                            │ │ │
│  │  │ ├─ Rules CRUD: /api/rules (existing)                    │ │ │
│  │  │ ├─ Settings KV: /api/settings (existing)                │ │ │
│  │  │ ├─ OBS Proxy: /api/obs/* (existing)                     │ │ │
│  │  │ └─ Webhooks: /api/webhooks (existing)                   │ │ │
│  │  └──────────────────────────────────────────────────────────┘ │ │
│  │                             │                                   │ │
│  │  ┌──────────────────────────▼──────────────────────────────┐ │ │
│  │  │ Service Layer                                           │ │ │
│  │  │ ├─ SceneManager: Create, update, delete scenes          │ │ │
│  │  │ ├─ SourceManager: Create, update, delete sources        │ │ │
│  │  │ ├─ CanvasEngine: Resolution, transforms, rendering      │ │ │
│  │  │ ├─ EventBus: Unified event pipeline (existing)          │ │ │
│  │  │ ├─ RuleEngine: Automation execution (existing)          │ │ │
│  │  │ ├─ AnimationEngine: Keyframes, timelines (new)          │ │ │
│  │  │ ├─ MixerEngine: Audio state, levels (new)               │ │ │
│  │  │ └─ AlertQueue: Alert rendering pipeline (new)           │ │ │
│  │  └──────────────────────────┬───────────────────────────────┘ │ │
│  │                             │                                   │ │
│  │  ┌──────────────────────────▼──────────────────────────────┐ │ │
│  │  │ State Persistence & Sync                                │ │ │
│  │  │ ├─ Scenes Table (Drizzle)                               │ │ │
│  │  │ ├─ Sources Table (Drizzle)                              │ │ │
│  │  │ ├─ SourceItems Table (geometry per scene)               │ │ │
│  │  │ ├─ Widgets Table (Drizzle, existing)                    │ │ │
│  │  │ ├─ Rules Table (Drizzle, existing)                      │ │ │
│  │  │ ├─ Settings Table (Drizzle, existing)                   │ │ │
│  │  │ ├─ Events Table (Drizzle, existing)                     │ │ │
│  │  │ └─ Connections Table (Drizzle, existing)                │ │ │
│  │  └──────────────────────────┬───────────────────────────────┘ │ │
│  │                             │                                   │ │
│  │  ┌──────────────────────────▼──────────────────────────────┐ │ │
│  │  │ Integration Adapters                                    │ │ │
│  │  │ ├─ TikTok: Chat, gift, follow events                   │ │ │
│  │  │ ├─ OBS: Scene sync, source sync, control               │ │ │
│  │  │ ├─ Saweria/Trakteer: Donation events                   │ │ │
│  │  │ └─ Generic Webhook: Custom integrations                │ │ │
│  │  └──────────────────────────────────────────────────────────┘ │ │
│  │                                                                 │ │
│  └─────────────────────────────────────────────────────────────────┘ │
│                                                                        │
│  ┌────────────────────── DATABASE (SQLite) ───────────────────────┐ │
│  │                                                                │ │
│  │  scenes │ sources │ source_items │ widgets │ rules │ settings │ │
│  │  events │ connections │ goals │ sounds │ stats_session         │ │
│  │                                                                │ │
│  └────────────────────────────────────────────────────────────────┘ │
│                                                                      │
└──────────────────────────────────────────────────────────────────────┘
```

---

## 3. Data Models & Schemas

### 3.1 Core Type Definitions

All types are defined in the shared package (`packages/shared/src/types.ts`) with Zod validators for API and database validation.

#### **Resolution & Coordinate System**

```typescript
export const resolutionSchema = z.enum([
  "1920x1080", // Landscape HD
  "1080x1920", // Portrait Full HD
  "1280x720",  // Landscape HD Ready
  "custom",
])
export type Resolution = z.infer<typeof resolutionSchema>

export interface ResolutionDimensions {
  width: number  // logical scene pixels
  height: number // logical scene pixels
  pixelAspectRatio: number // 1.0 for square pixels
}

// Map resolution enum to dimensions
const resolutionMap: Record<Exclude<Resolution, "custom">, ResolutionDimensions> = {
  "1920x1080": { width: 1920, height: 1080, pixelAspectRatio: 1.0 },
  "1080x1920": { width: 1080, height: 1920, pixelAspectRatio: 1.0 },
  "1280x720": { width: 1280, height: 720, pixelAspectRatio: 1.0 },
}

export interface CustomResolution extends ResolutionDimensions {
  _custom: true
  name: string
}
```

**Coordinate System:**
- Scene coordinates are always in logical pixels (1920x1080 = 1920 logical pixels wide)
- Preview rendering scales from logical pixels to screen pixels based on container width
- Canvas engine maintains the mapping between coordinate systems
- Zoom is calculated: `zoomLevel = canvasContainerWidth / logicalWidth`

#### **Transform Geometry**

```typescript
export const transformSchema = z.strictObject({
  x: z.number().finite(), // Position in logical scene pixels
  y: z.number().finite(), // Position in logical scene pixels
  width: z.number().positive().finite(), // Size in logical pixels
  height: z.number().positive().finite(), // Size in logical pixels
  rotation: z.number().min(-360).max(360), // Degrees, 0-360
  scaleX: z.number().positive(), // Horizontal scale factor
  scaleY: z.number().positive(), // Vertical scale factor
  opacity: z.number().min(0).max(1), // 0.0 (transparent) to 1.0 (opaque)
  visible: z.boolean(), // Visibility toggle
  locked: z.boolean(), // Prevent accidental edits
})
export type Transform = z.infer<typeof transformSchema>

export const cropSchema = z.strictObject({
  left: z.number().nonnegative(), // Crop from left (pixels)
  top: z.number().nonnegative(), // Crop from top (pixels)
  right: z.number().nonnegative(), // Crop from right (pixels)
  bottom: z.number().nonnegative(), // Crop from bottom (pixels)
})
export type Crop = z.infer<typeof cropSchema>

export interface BoundingBox {
  left: number
  top: number
  right: number
  bottom: number
  width: number
  height: number
  centerX: number
  centerY: number
}
```

#### **Source Definition (Shared Configuration)**

Defines WHAT a source is; not tied to any particular scene.

```typescript
export const sourceKindSchema = z.enum([
  "camera",      // Real-time camera capture
  "screen",      // Screen/window capture
  "video",       // Playback video file
  "image",       // Static image
  "text",        // Dynamic text
  "widget",      // Tikwiwid widget (alert, chat, goal, etc.)
  "browser",     // Browser source / web page
  "audio",       // Audio input / file
  "color",       // Solid color fill
  "nested",      // Scene within scene
  "custom",      // User-defined (via plugin or HTML)
])
export type SourceKind = z.infer<typeof sourceKindSchema>

export const sourceDefinitionSchema = z.strictObject({
  id: z.string().min(1).max(80),
  name: z.string().trim().min(1).max(80),
  kind: sourceKindSchema,
  
  // Generic properties
  enabled: z.boolean().default(true),
  tags: z.array(z.string().max(50)).default([]),
  
  // Kind-specific configuration
  config: z.union([
    // Camera source: { deviceId: "camera:0", frameRate: 30 }
    z.strictObject({
      type: z.literal("camera"),
      deviceId: z.string().min(1),
      frameRate: z.number().int().min(1).max(60),
    }),
    
    // Screen source: { displayId: 0, includeAudio: false }
    z.strictObject({
      type: z.literal("screen"),
      displayId: z.number().nonnegative(),
      includeAudio: z.boolean(),
      includeDeviceAudio: z.boolean(),
    }),
    
    // Video file: { filePath: "...", volume: 1.0 }
    z.strictObject({
      type: z.literal("video"),
      filePath: z.string().min(1),
      volume: z.number().min(0).max(1),
      loop: z.boolean(),
    }),
    
    // Image: { filePath: "..." }
    z.strictObject({
      type: z.literal("image"),
      filePath: z.string().min(1),
    }),
    
    // Text: { content: "...", font: "..." }
    z.strictObject({
      type: z.literal("text"),
      content: z.string().max(4096),
      fontFamily: z.string().max(100),
      fontSize: z.number().int().min(8).max(256),
      fontColor: z.string().regex(/^#[a-fA-F0-9]{6}$/),
      fontWeight: z.enum(["normal", "bold", "lighter"]),
      shadowEnabled: z.boolean(),
    }),
    
    // Widget: { widgetId: "...", kind: "alert" }
    z.strictObject({
      type: z.literal("widget"),
      widgetId: z.string().min(1),
    }),
    
    // Browser: { url: "...", css: "..." }
    z.strictObject({
      type: z.literal("browser"),
      url: z.string().url(),
      customCss: z.string().max(10000).optional(),
    }),
    
    // Audio: { deviceId: "..." }
    z.strictObject({
      type: z.literal("audio"),
      deviceId: z.string().min(1),
    }),
    
    // Color: { color: "#RRGGBB" }
    z.strictObject({
      type: z.literal("color"),
      color: z.string().regex(/^#[a-fA-F0-9]{6}$/),
    }),
    
    // Catch-all for others
    z.strictObject({ type: z.any() }),
  ]),
  
  createdAt: z.number().int(), // Timestamp
  updatedAt: z.number().int(), // Timestamp
})
export type SourceDefinition = z.infer<typeof sourceDefinitionSchema>
```

#### **Scene Item (Scene-Specific Geometry)**

Links a source to a scene with geometry, visibility, and layer info.

```typescript
export const sceneItemSchema = z.strictObject({
  id: z.string().min(1).max(80), // Unique within scene
  sourceId: z.string().min(1).max(80), // Reference to SourceDefinition
  sceneId: z.string().min(1).max(80), // Reference to Scene
  
  // Geometry and appearance
  transform: transformSchema,
  crop: cropSchema.optional(),
  
  // Layer order: higher layerIndex = top of stack
  layerIndex: z.number().int().nonnegative(),
  
  // Sizing mode
  sizingMode: z.enum([
    "fixed",           // Fixed size; ignore source content
    "fitContent",      // Adjust to source dimensions
    "proportionalScale", // Scale proportionally to scene
    "responsive",      // CSS flexbox mode
  ]),
  
  // Filters and effects
  filters: z.array(z.strictObject({
    name: z.string().max(80),
    enabled: z.boolean(),
    blendMode: z.enum([
      "normal", "add", "subtract", "multiply", "lighten", "screen"
    ]),
    // Generic effect parameters stored as JSON
    params: z.record(z.unknown()),
  })),
  
  createdAt: z.number().int(),
  updatedAt: z.number().int(),
})
export type SceneItem = z.infer<typeof sceneItemSchema>
```

#### **Scene (Collection of Sources)**

```typescript
export const sceneSchema = z.strictObject({
  id: z.string().min(1).max(80).regex(/^[a-zA-Z0-9_-]+$/),
  name: z.string().trim().min(1).max(80),
  
  resolution: resolutionSchema,
  customResolution: z.instanceof(CustomResolution).optional(),
  
  // Scene settings
  backgroundColor: z.string().regex(/^#[a-fA-F0-9]{6}$/),
  
  // Items and transitions
  items: z.array(sceneItemSchema), // Populated via JOIN; not stored directly
  transitionId: z.string().min(1).max(80).optional(), // Reference to Transition
  transitionDuration: z.number().int().min(0).max(5000), // ms
  
  // Hotkey assignment
  hotkeyId: z.string().min(1).optional(),
  
  // Linked OBS scene (if any)
  linkedObsSceneName: z.string().max(512).optional(),
  
  // Metadata
  tags: z.array(z.string().max(50)).default([]),
  createdAt: z.number().int(),
  updatedAt: z.number().int(),
})
export type Scene = z.infer<typeof sceneSchema>
```

#### **Scene Collection**

Groups scenes for organization and switching.

```typescript
export const sceneCollectionSchema = z.strictObject({
  id: z.string().min(1).max(80).regex(/^[a-zA-Z0-9_-]+$/),
  name: z.string().trim().min(1).max(80),
  description: z.string().max(500).optional(),
  
  // Scene IDs in order
  sceneIds: z.array(z.string().min(1).max(80)),
  
  // Which scene is active in this collection
  activeSceneId: z.string().min(1).max(80),
  
  createdAt: z.number().int(),
  updatedAt: z.number().int(),
})
export type SceneCollection = z.infer<typeof sceneCollectionSchema>
```

#### **Transition Model**

```typescript
export const transitionSchema = z.discriminatedUnion("type", [
  z.strictObject({
    type: z.literal("cut"),
  }),
  z.strictObject({
    type: z.literal("fade"),
    easingFunction: z.enum(["linear", "easeInOut", "easeIn", "easeOut"]),
  }),
  z.strictObject({
    type: z.literal("slide"),
    direction: z.enum(["left", "right", "up", "down"]),
    easingFunction: z.enum(["linear", "easeInOut", "easeIn", "easeOut"]),
  }),
  z.strictObject({
    type: z.literal("zoom"),
    easingFunction: z.enum(["linear", "easeInOut", "easeIn", "easeOut"]),
  }),
])
export type Transition = z.infer<typeof transitionSchema>
```

### 3.2 Widget Instance Model

```typescript
export interface WidgetInstance {
  id: string
  kind: WidgetKind
  name: string
  
  // Current state
  config: WidgetConfig
  
  // Rendering context
  queue: QueuedAlert[] // For alert widgets
  stats: WidgetStats
  
  // Metadata
  createdAt: number
  updatedAt: number
}

export interface QueuedAlert {
  id: string
  eventId: string // Reference to event
  eventType: "chat" | "gift" | "donation" | "follow"
  displayText: string
  amount?: number
  currency?: string
  avatarUrl?: string
  expiresAt: number // Timestamp
  priority: number // Higher priority shows first
}

export interface WidgetStats {
  alertsShown: number
  lastAlertAt?: number
  eventsProcessed: number
}
```

### 3.3 Audio Mixer State

```typescript
export interface MixerChannel {
  id: string
  name: string // "Microphone", "Desktop Audio", "Media", etc.
  enabled: boolean
  muted: boolean
  
  // Levels: 0-150%, where 100% = no gain change
  gainDb: number // Decibels: 0 to -60
  
  // Pan: -1.0 (left) to 1.0 (right), 0.0 = center
  panValue: number
  
  // Peak meter: 0-1.0 (should not exceed 1.0 to avoid clipping)
  peakLevel: number
  rmsLevel: number // RMS for average level
}

export interface MixerState {
  channels: MixerChannel[]
  masterGainDb: number
  masterMuted: boolean
  
  // LUT for visualization
  peakLevels: Record<string, number[]> // Channel ID -> last 60 samples
  
  // State
  recordingAudioLevel: number // Current recording level
  streamingAudioLevel: number // Current streaming level
}
```

### 3.4 Animation / Keyframe Model

```typescript
export interface Keyframe {
  timeMs: number // Time within timeline
  value: unknown // Type depends on property
  easing: "linear" | "easeIn" | "easeOut" | "easeInOut" | "custom"
  customEasingCurve?: string // CSS cubic-bezier() or Path2D
}

export interface AnimationTrack {
  id: string
  property: string // "opacity", "transform.x", "transform.y", "transform.scale", etc.
  keyframes: Keyframe[]
}

export interface AnimationTimeline {
  id: string
  name: string
  
  // Tracks
  tracks: AnimationTrack[]
  
  // Playback
  durationMs: number
  loop: boolean
  autoPlay: boolean
  
  // Target
  sourceId: string
  
  createdAt: number
  updatedAt: number
}
```

---

## 4. State Tree Structure

Frontend state is managed in a Zustand store representing the complete workspace:

```typescript
interface WorkspaceState {
  // ========== Scene Management ==========
  scenes: Scene[]
  sceneCollections: SceneCollection[]
  activeCollectionId: string
  activeSceneId: string
  
  // ========== Source Management ==========
  sources: SourceDefinition[] // Shared source definitions
  
  // ========== Widget Management ==========
  widgets: WidgetInstance[]
  
  // ========== Canvas State ==========
  canvas: {
    resolution: Resolution
    customResolution?: CustomResolution
    // Currently selected items for editing
    selectedSceneItemIds: string[]
    // Transform in progress (for real-time feedback)
    activeTransform?: {
      sceneItemId: string
      operation: "move" | "resize" | "rotate"
      startTransform: Transform
      currentTransform: Transform
    }
    // Zoom / pan
    zoom: number // 1.0 = 100%
    panX: number
    panY: number
  }
  
  // ========== Audio/Mixer State ==========
  mixer: MixerState
  
  // ========== UI Layout State ==========
  ui: {
    // Dock panel layout
    leftDockCollapsed: boolean
    rightDockCollapsed: boolean
    bottomDockCollapsed: boolean
    
    // Panel sizes (% or px)
    leftDockWidth: number
    rightDockWidth: number
    bottomDockHeight: number
    
    // Active tabs
    leftPanelTab: "scenes" | "sources" | "properties"
    rightPanelTab: "properties" | "chat" | "activity"
    bottomPanelTab: "mixer" | "transitions" | "controls"
    
    // UI mode
    studioMode: boolean
    fullscreen: boolean
  }
  
  // ========== Sync State ==========
  sync: {
    // Pending mutations (for optimistic updates)
    pending: Array<{
      id: string
      operation: "create" | "update" | "delete"
      resource: "scene" | "source" | "sceneItem"
      data: unknown
      timestamp: number
    }>
    
    // Last sync timestamp
    lastSyncAt: number
    
    // Connection state
    connected: boolean
    
    // Error state
    errors: Array<{
      id: string
      message: string
      resource: string
      timestamp: number
    }>
  }
}
```

---

## 5. Service Layer Architecture

### 5.1 Scene Manager Service

Responsible for scene CRUD and transitions.

```typescript
interface SceneManager {
  // Create
  createScene(input: {
    name: string
    resolution: Resolution
    customResolution?: CustomResolution
  }): Promise<Scene>
  
  // Read
  getScene(sceneId: string): Promise<Scene>
  listScenes(): Promise<Scene[]>
  
  // Update
  updateScene(sceneId: string, patch: Partial<Scene>): Promise<Scene>
  renameScene(sceneId: string, newName: string): Promise<Scene>
  
  // Delete
  deleteScene(sceneId: string): Promise<void>
  
  // Duplicate
  duplicateScene(sceneId: string, newName: string): Promise<Scene>
  
  // Collection management
  createCollection(name: string, sceneIds: string[]): Promise<SceneCollection>
  deleteCollection(collectionId: string): Promise<void>
  
  // Transitions
  setTransition(sceneId: string, transition: Transition, durationMs: number): Promise<void>
  triggerTransition(toSceneId: string): Promise<void>
  
  // Import/Export
  exportScene(sceneId: string): Promise<string> // JSON
  importScene(jsonData: string): Promise<Scene>
  
  // OBS Sync
  linkObsScene(sceneId: string, obsSceneName: string): Promise<void>
  unlinkObsScene(sceneId: string): Promise<void>
  syncObsScenes(): Promise<ObsSceneMapping[]>
}
```

**Error Handling:**
- **Scene not found:** Return 404 with message "Scene {id} not found"
- **Name conflict:** Return 409 with message "Scene name already exists"
- **Invalid resolution:** Return 400 with validation error
- **OBS not connected:** Return 503 with message "OBS Studio is not connected"

**Events Emitted:**
- `scene:created` - new scene added
- `scene:updated` - scene properties changed
- `scene:deleted` - scene removed
- `scene:activated` - scene became active
- `transition:triggered` - scene transition started

### 5.2 Source Manager Service

Manages source definitions and their instances within scenes.

```typescript
interface SourceManager {
  // Source Definition CRUD
  createSource(input: Partial<SourceDefinition>): Promise<SourceDefinition>
  getSource(sourceId: string): Promise<SourceDefinition>
  listSources(): Promise<SourceDefinition[]>
  updateSource(sourceId: string, patch: Partial<SourceDefinition>): Promise<SourceDefinition>
  deleteSource(sourceId: string): Promise<void>
  
  // Scene Item CRUD (source instance in a scene)
  addSourceToScene(sceneId: string, sourceId: string, initialTransform?: Transform): Promise<SceneItem>
  removeSourceFromScene(sceneId: string, sceneItemId: string): Promise<void>
  getSceneItem(sceneId: string, sceneItemId: string): Promise<SceneItem>
  listSceneItems(sceneId: string): Promise<SceneItem[]>
  
  // Update scene item
  updateSceneItem(sceneId: string, sceneItemId: string, patch: Partial<SceneItem>): Promise<SceneItem>
  
  // Layering
  reorderItems(sceneId: string, itemIds: string[]): Promise<void>
  bringToFront(sceneId: string, sceneItemId: string): Promise<void>
  sendToBack(sceneId: string, sceneItemId: string): Promise<void>
  
  // Grouping (virtual)
  groupItems(sceneId: string, itemIds: string[], groupName?: string): Promise<SceneItem>
  ungroupItems(sceneId: string, groupId: string): Promise<SceneItem[]>
  
  // Duplication
  duplicateSceneItem(sceneId: string, sceneItemId: string): Promise<SceneItem>
  
  // Alignment
  alignItems(sceneId: string, itemIds: string[], alignment: "left" | "center" | "right" | "top" | "middle" | "bottom"): Promise<void>
  distributeItems(sceneId: string, itemIds: string[], axis: "x" | "y"): Promise<void>
}
```

**Error Handling:**
- **Source not found:** Return 404
- **Source in use (delete):** Return 409 with count of scenes using it
- **Scene item not found:** Return 404
- **Invalid transform:** Return 400 with validation error
- **Circular nesting:** Return 400 (source referencing itself)

**Events Emitted:**
- `source:created` / `source:updated` / `source:deleted`
- `sceneItem:created` / `sceneItem:updated` / `sceneItem:deleted`
- `sceneItem:transformed` - geometry changed
- `sceneItem:layerChanged` - z-order modified

### 5.3 Canvas Engine Service

Handles coordinate transformations, rendering, and hit detection.

```typescript
interface CanvasEngine {
  // Resolution & dimensions
  setResolution(resolution: Resolution, custom?: CustomResolution): void
  getResolution(): ResolutionDimensions
  
  // Coordinate transformation
  logicalToScreen(point: { x: number; y: number }, zoom: number, panX: number, panY: number): { x: number; y: number }
  screenToLogical(point: { x: number; y: number }, zoom: number, panX: number, panY: number): { x: number; y: number }
  
  // Bounding box calculations
  getItemBounds(item: SceneItem): BoundingBox
  getTransformedBounds(item: SceneItem, transform: Transform): BoundingBox
  
  // Hit detection
  hitTest(screenX: number, screenY: number, sceneItems: SceneItem[], zoom: number, panX: number, panY: number): {
    sceneItemId?: string
    handle?: "top-left" | "top" | "top-right" | "right" | "bottom-right" | "bottom" | "bottom-left" | "left" | "rotate"
  }
  
  // Snapping
  snapTransform(transform: Transform, otherItems: SceneItem[], snapDistance: number): Transform
  getSnapGuides(itemId: string, sceneItems: SceneItem[]): SnapGuide[]
  
  // Safe area & guides
  getSafeArea(): BoundingBox // For broadcast-safe content
  getGridLines(spacing: number): GridLine[]
  
  // Rendering
  renderPreview(ctx: CanvasRenderingContext2D, scene: Scene, items: SceneItem[]): void
}
```

### 5.4 Widget Instance Registry

Tracks and manages widget instances across the workspace.

```typescript
interface WidgetRegistry {
  // Lifecycle
  createWidget(kind: WidgetKind, name: string, config?: WidgetConfig): Promise<WidgetInstance>
  getWidget(widgetId: string): Promise<WidgetInstance>
  listWidgets(): Promise<WidgetInstance[]>
  updateWidget(widgetId: string, patch: Partial<WidgetInstance>): Promise<WidgetInstance>
  deleteWidget(widgetId: string): Promise<void>
  
  // Queue management (for alert, chat widgets)
  enqueueAlert(widgetId: string, alert: QueuedAlert): void
  dequeueAlert(widgetId: string): QueuedAlert | undefined
  flushQueue(widgetId: string): void
  
  // Stats
  recordAlert(widgetId: string, alert: QueuedAlert): void
  getStats(widgetId: string): WidgetStats
}
```

### 5.5 Persistence Service

Handles database operations and change tracking.

```typescript
interface PersistenceService {
  // Transactions
  transaction<T>(fn: () => Promise<T>): Promise<T>
  
  // Scene persistence
  saveScene(scene: Scene): Promise<void>
  loadScene(sceneId: string): Promise<Scene>
  deleteSceneAndItems(sceneId: string): Promise<void>
  
  // Source persistence
  saveSource(source: SourceDefinition): Promise<void>
  loadSource(sourceId: string): Promise<SourceDefinition>
  
  // Scene item persistence
  saveSceneItem(item: SceneItem): Promise<void>
  deleteSceneItem(sceneId: string, sceneItemId: string): Promise<void>
  loadSceneItems(sceneId: string): Promise<SceneItem[]>
  
  // Change tracking
  trackChange(operation: "create" | "update" | "delete", resource: string, data: unknown): void
  getPendingChanges(): PendingChange[]
  clearPendingChanges(): void
  
  // Offline resilience
  hydrate(): Promise<void> // Load all workspace state from DB
  backup(): Promise<Blob> // Export entire workspace
  restore(blob: Blob): Promise<void> // Import workspace
  
  // Conflict resolution
  resolveConflict(local: unknown, remote: unknown): unknown // Last-write-wins
}
```

### 5.6 Event Bus (Enhanced)

```typescript
interface EventBus {
  // Existing functionality (from audit)
  subscribe(handler: (event: AppEvent) => void): () => void
  publish(event: AppEvent): void
  
  // New functionality
  subscribeToWorkspaceEvents(handler: (event: WorkspaceEvent) => void): () => void
  
  // Filter subscriptions
  subscribeToSourceType(type: string, handler: (event: AppEvent) => void): () => void
  subscribeToRuleMatches(ruleId: string, handler: (action: RuleAction) => void): () => void
}

type WorkspaceEvent = 
  | { type: "scene:created"; scene: Scene }
  | { type: "scene:updated"; scene: Scene }
  | { type: "source:transformed"; sceneId: string; sceneItemId: string; transform: Transform }
  | { type: "selection:changed"; selectedIds: string[] }
  | // ... etc
```

### 5.7 Alert Queue Service

Manages incoming donations/gifts/followers and their playback.

```typescript
interface AlertQueue {
  // Incoming events
  enqueue(event: AppEvent): void
  dequeue(): AppEvent | undefined
  peek(): AppEvent | undefined
  
  // Playback control
  play(): Promise<void>
  pause(): void
  resume(): void
  stop(): void
  
  // Widget rendering
  renderAlert(event: AppEvent, widgetConfig: WidgetConfig): HTMLElement
  
  // State
  getState(): "idle" | "playing" | "paused"
  getQueueLength(): number
  getCurrentAlert(): AppEvent | undefined
}
```

### 5.8 Animation Engine

Manages keyframe animations and playback.

```typescript
interface AnimationEngine {
  // Lifecycle
  createTimeline(scene: AnimationTimeline): Promise<AnimationTimeline>
  loadTimeline(timelineId: string): Promise<AnimationTimeline>
  updateTimeline(timelineId: string, patch: Partial<AnimationTimeline>): Promise<AnimationTimeline>
  deleteTimeline(timelineId: string): Promise<void>
  
  // Playback
  play(timelineId: string, options?: { onFrame?: (frame: number) => void }): void
  pause(timelineId: string): void
  stop(timelineId: string): void
  seek(timelineId: string, timeMs: number): void
  
  // Keyframe editing
  addKeyframe(timelineId: string, trackId: string, keyframe: Keyframe): void
  removeKeyframe(timelineId: string, trackId: string, timeMs: number): void
  updateKeyframe(timelineId: string, trackId: string, timeMs: number, patch: Partial<Keyframe>): void
  
  // Rendering
  evaluateFrame(timeline: AnimationTimeline, timeMs: number): Record<string, unknown> // Property -> value
}
```

### 5.9 Audio Engine

Manages mixer state and audio input/output.

```typescript
interface AudioEngine {
  // Initialization
  initialize(context: AudioContext): Promise<void>
  
  // Channels
  listChannels(): MixerChannel[]
  updateChannel(channelId: string, patch: Partial<MixerChannel>): void
  
  // Master
  setMasterGain(gainDb: number): void
  setMasterMute(muted: boolean): void
  
  // Monitoring
  getChannelLevel(channelId: string): { peak: number; rms: number }
  getMasterLevel(): { peak: number; rms: number }
  
  // State persistence
  saveState(): Promise<void>
  loadState(): Promise<MixerState>
}
```

### 5.10 Integration Manager

Coordinates connection state and event streams.

```typescript
interface IntegrationManager {
  // Connection lifecycle
  connect(service: Service, config: ConnectionConfig): Promise<ConnectionView>
  disconnect(service: Service): Promise<void>
  
  // Status
  getConnectionStatus(service: Service): ConnectionView
  listConnections(): ConnectionView[]
  
  // Event handling
  onConnectionStateChange(handler: (service: Service, state: ConnectionView) => void): () => void
  
  // OBS-specific
  syncObsScenes(): Promise<ObsSceneMapping[]>
  executeObsAction(action: ObsAction): Promise<boolean>
}
```

### 5.11 Automation Engine (Enhanced)

```typescript
interface AutomationEngine {
  // Existing (from audit)
  executeRule(rule: Rule, event: AppEvent): Promise<void>
  
  // New: Preview
  previewRule(rule: Rule, event: AppEvent): {
    matched: boolean
    actionsToExecute: RuleAction[]
    description: string
  }
  
  // New: Scheduling
  scheduleAction(action: RuleAction, delayMs: number): Promise<void>
  cancelScheduledAction(actionId: string): Promise<void>
}
```

---

## 6. API Contracts

### 6.1 Scene API

```
GET    /api/scenes
       Response: { scenes: Scene[] }
       Error: 500 if DB connection fails

POST   /api/scenes
       Body: { name: string, resolution: Resolution, customResolution?: CustomResolution }
       Response: { scene: Scene }
       Error: 400 (validation), 409 (name conflict)

GET    /api/scenes/:id
       Response: { scene: Scene (with items loaded) }
       Error: 404

PUT    /api/scenes/:id
       Body: Partial<Scene>
       Response: { scene: Scene }
       Error: 400 (validation), 404, 409 (conflict)
       Note: Use ETag for optimistic concurrency control

PATCH  /api/scenes/:id
       Same as PUT but only provided fields are updated

DELETE /api/scenes/:id
       Response: { deleted: true }
       Error: 404

POST   /api/scenes/:id/duplicate
       Body: { newName: string }
       Response: { scene: Scene }
       Error: 404

POST   /api/scenes/:id/transition
       Body: { transition: Transition, durationMs: number }
       Response: { scene: Scene }
       Error: 400 (validation), 404

GET    /api/scenes/:id/items
       Response: { items: SceneItem[] }
       Error: 404

POST   /api/scene-collections
       Body: { name: string, sceneIds: string[] }
       Response: { collection: SceneCollection }
       Error: 400, 409

DELETE /api/scene-collections/:id
       Error: 404
```

### 6.2 Source API

```
GET    /api/sources
       Response: { sources: SourceDefinition[] }

POST   /api/sources
       Body: Partial<SourceDefinition>
       Response: { source: SourceDefinition }
       Error: 400 (validation)

GET    /api/sources/:id
       Response: { source: SourceDefinition }
       Error: 404

PUT    /api/sources/:id
       Body: Partial<SourceDefinition>
       Response: { source: SourceDefinition }
       Error: 400, 404

DELETE /api/sources/:id
       Response: { deleted: true, scenesAffected: number }
       Error: 404

POST   /api/sources/:id/duplicate
       Body: { newName: string }
       Response: { source: SourceDefinition }
       Error: 404

POST   /api/scenes/:sceneId/items
       Body: { sourceId: string, transform?: Transform }
       Response: { item: SceneItem }
       Error: 400 (validation), 404 (scene or source not found)

GET    /api/scenes/:sceneId/items/:itemId
       Response: { item: SceneItem }
       Error: 404

PUT    /api/scenes/:sceneId/items/:itemId
       Body: Partial<SceneItem>
       Response: { item: SceneItem }
       Error: 400, 404

DELETE /api/scenes/:sceneId/items/:itemId
       Error: 404

POST   /api/scenes/:sceneId/items/:itemId/reorder
       Body: { newLayerIndex: number }
       Response: { items: SceneItem[] }
       Error: 404

POST   /api/scenes/:sceneId/items/align
       Body: { itemIds: string[], alignment: AlignmentMode }
       Response: { items: SceneItem[] }
       Error: 400, 404
```

### 6.3 Widget API

```
GET    /api/widgets
       Response: { widgets: WidgetInstance[] }

POST   /api/widgets
       Body: { kind: WidgetKind, name: string, config?: WidgetConfig }
       Response: { widget: WidgetInstance }
       Error: 400 (validation)

GET    /api/widgets/:id
       Response: { widget: WidgetInstance }
       Error: 404

PUT    /api/widgets/:id
       Body: Partial<WidgetInstance>
       Response: { widget: WidgetInstance }
       Error: 400, 404

DELETE /api/widgets/:id
       Error: 404

POST   /api/widgets/:id/queue
       Body: { event: AppEvent }
       Response: { queued: true, position: number }
       Error: 404

GET    /api/widgets/:id/queue
       Response: { queue: QueuedAlert[], currentAlert?: QueuedAlert }
       Error: 404

POST   /api/widgets/:id/queue/flush
       Response: { flushed: number }
       Error: 404
```

### 6.4 WebSocket Protocol

Real-time updates over `/ws?channel=workspace`:

```typescript
// Client subscribes:
ws.send(JSON.stringify({
  type: "subscribe",
  channels: ["workspace", "chat", "alerts"]
}))

// Server sends:
{
  type: "scene:created" | "scene:updated" | "scene:deleted",
  data: Scene
}

{
  type: "sceneItem:transformed",
  data: { sceneId, sceneItemId, transform }
}

{
  type: "event:received",
  data: AppEvent
}

{
  type: "connection:stateChanged",
  data: { service: Service, state: ConnectionView }
}

{
  type: "alert:queued",
  data: { widgetId, alert: QueuedAlert }
}
```

---

## 7. Data Persistence & Migration Strategy

### 7.1 Database Schema (Drizzle)

New tables to add:

```typescript
// Scenes table
export const scenes = sqliteTable(
  "scenes",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    resolution: text("resolution").notNull(), // "1920x1080", "custom", etc.
    customResolutionData: text("custom_resolution_data", { mode: "json" }),
    backgroundColor: text("background_color").notNull(),
    transitionId: text("transition_id"),
    transitionDuration: integer("transition_duration").default(500),
    linkedObsSceneName: text("linked_obs_scene_name"),
    tags: text("tags", { mode: "json" }).default("[]"),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull(),
  },
  (t) => [
    index("idx_scenes_updated_at").on(t.updatedAt),
    uniqueIndex("idx_scenes_name").on(t.name),
  ]
)

// Sources table
export const sources = sqliteTable(
  "sources",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    kind: text("kind").notNull(),
    config: text("config", { mode: "json" }).notNull(),
    enabled: integer("enabled").default(1),
    tags: text("tags", { mode: "json" }).default("[]"),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull(),
  },
  (t) => [
    index("idx_sources_updated_at").on(t.updatedAt),
    index("idx_sources_kind").on(t.kind),
  ]
)

// Scene items (sources within scenes)
export const sceneItems = sqliteTable(
  "scene_items",
  {
    id: text("id").primaryKey(),
    sceneId: text("scene_id").notNull().references(() => scenes.id, { onDelete: "cascade" }),
    sourceId: text("source_id").notNull().references(() => sources.id, { onDelete: "cascade" }),
    transform: text("transform", { mode: "json" }).notNull(),
    crop: text("crop", { mode: "json" }),
    layerIndex: integer("layer_index").notNull(),
    sizingMode: text("sizing_mode").notNull(),
    filters: text("filters", { mode: "json" }).default("[]"),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull(),
  },
  (t) => [
    index("idx_scene_items_scene_id").on(t.sceneId),
    index("idx_scene_items_source_id").on(t.sourceId),
    index("idx_scene_items_layer").on(t.layerIndex),
    uniqueIndex("idx_scene_items_unique").on(t.sceneId, t.id),
  ]
)

// Scene collections
export const sceneCollections = sqliteTable(
  "scene_collections",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    description: text("description"),
    sceneIds: text("scene_ids", { mode: "json" }).notNull(),
    activeSceneId: text("active_scene_id").notNull(),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull(),
  },
  (t) => [
    index("idx_scene_collections_updated_at").on(t.updatedAt),
  ]
)

// Animation timelines
export const animationTimelines = sqliteTable(
  "animation_timelines",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    sourceId: text("source_id").notNull().references(() => sources.id, { onDelete: "cascade" }),
    tracks: text("tracks", { mode: "json" }).notNull(),
    durationMs: integer("duration_ms").notNull(),
    loop: integer("loop").default(0),
    autoPlay: integer("auto_play").default(0),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull(),
  },
  (t) => [
    index("idx_animation_timelines_source_id").on(t.sourceId),
  ]
)

// Viewer count snapshots (for analytics)
export const viewerCountSnapshots = sqliteTable(
  "viewer_count_snapshots",
  {
    id: text("id").primaryKey(),
    service: text("service").notNull(), // "tiktok", "twitch", "youtube"
    viewerCount: integer("viewer_count").notNull(),
    peakViewerCount: integer("peak_viewer_count").notNull(),
    timestamp: integer("timestamp", { mode: "timestamp_ms" }).notNull(),
  },
  (t) => [
    index("idx_snapshots_service").on(t.service),
    index("idx_snapshots_timestamp").on(t.timestamp),
  ]
)
```

### 7.2 Migration Path from Current State

**Phase 1: Backend Setup (Day 1-2)**
1. Add new tables to schema
2. Create Drizzle migration file
3. Run migration (creates tables)
4. Existing data remains untouched

**Phase 2: API Implementation (Day 2-3)**
1. Implement `/api/scenes` CRUD endpoints
2. Implement `/api/sources` CRUD endpoints
3. Implement `/api/scenes/:id/items` CRUD endpoints
4. Add error handling and validation

**Phase 3: Frontend Migration (Day 3-4)**
1. Create Zustand workspace store
2. Replace local state in `StudioWorkspace.tsx` with API calls
3. Add optimistic updates for immediate UI feedback
4. Migrate existing settings data to new schema

**Phase 4: Sync & Validation (Day 4-5)**
1. Add WebSocket real-time updates
2. Conflict resolution (last-write-wins)
3. Test multi-window synchronization
4. Offline mode testing

### 7.3 Change Tracking

Frontend maintains a queue of pending changes:

```typescript
interface PendingChange {
  id: string // UUID for deduplication
  operation: "create" | "update" | "delete"
  resource: "scene" | "source" | "sceneItem"
  resourceId: string
  data: unknown
  timestamp: number
  retries: number
  status: "pending" | "failed" | "synced"
}
```

**Flow:**
1. User modifies scene (e.g., moves source)
2. UI updates immediately (optimistic)
3. Change added to pending queue
4. API request sent in background
5. If success: mark as synced, remove from queue
6. If error: mark as failed, show user, retry on next sync

### 7.4 Offline Resilience

- All pending changes persisted to IndexedDB
- WebSocket reconnection replays pending changes
- Conflict detection: compare local version with server version
- User gets dialog: "Keep local changes" vs "Use server version"

---

## 8. Integration Points with Existing Backend

### 8.1 Reused Components

The following existing backend components are reused directly:

1. **EventBus** (`apps/server/src/core/event-bus.ts`)
   - Pub/sub system for all events (chat, donation, gift, etc.)
   - New workspace events added as discriminated union

2. **RuleEngine** (`apps/server/src/rules/engine.ts`)
   - Condition evaluation and action execution
   - Alert and OBS action routing
   - Integration with new Widget service

3. **Connectors** (`apps/server/src/connectors/`)
   - TikTok SDK integration
   - OBS WebSocket client
   - Webhook receivers (Saweria, Trakteer)
   - All continue to function unchanged

4. **Database Layer** (`apps/server/src/db/`)
   - Drizzle ORM and schema management
   - New tables follow existing patterns (documentTable helper)
   - Migrations auto-generated

5. **API Framework** (`apps/server/src/api/`)
   - Hono web framework
   - Validation patterns (Zod schemas)
   - New endpoints follow existing conventions

### 8.2 Modified Components

1. **WsHub** (`apps/server/src/core/ws-hub.ts`)
   - Add `broadcastWorkspaceEvent()` method
   - Subscribe to scene changes and emit to connected clients

2. **Connector Manager** (`apps/server/src/connectors/manager.ts`)
   - Fix: Remove OBS → 'simulator' source mapping
   - Add: Publish `connection:stateChanged` workspace event

3. **Index/Server Entry** (`apps/server/src/index.ts`)
   - Register new scene/source API routes
   - Initialize SceneManager, SourceManager services
   - Set up workspace event broadcasting

### 8.3 New Backend Services

New services implement business logic and are injected into API routes:

```typescript
// In apps/server/src/index.ts
const sceneManager = new SceneManager(db)
const sourceManager = new SourceManager(db)
const canvasEngine = new CanvasEngine()
const persistenceService = new PersistenceService(db)

registerScenesApi(app, sceneManager, wsHub)
registerSourcesApi(app, sourceManager, wsHub)
registerWidgetsApi(app, widgetRegistry, wsHub)
// ... etc
```

---

## 9. Rendering Architecture

### 9.1 DOM-Based Rendering for Widgets

Widgets use DOM rendering (not Canvas) for:
- Alert boxes
- Chat displays
- Donation goals
- Viewer count
- Sponsor banners
- Custom HTML widgets

**Approach:**
- Each widget instance has a container DIV
- React component renders widget DOM
- CSS animations for entrance/exit
- Canvas engine composites DOM as overlay on canvas (using drawImage or similar)

### 9.2 Multi-Resolution Output

Preview scaling:

```typescript
// Logical scene: 1920x1080
// Container: 1280px wide (browser window)
// Zoom = 1280 / 1920 = 0.667

const getPreviewScale = (containerWidth: number, logicalWidth: number) => {
  return containerWidth / logicalWidth
}

// When rendering:
const screenX = logicalX * scale + panX
const screenY = logicalY * scale + panY
```

### 9.3 Real Media Capture

Sources that capture real media:

1. **Camera (getUserMedia)**
   ```typescript
   const stream = await navigator.mediaDevices.getUserMedia({
     video: { deviceId: cameraId }
   })
   const videoElement = document.createElement('video')
   videoElement.srcObject = stream
   // Render via canvas.drawImage()
   ```

2. **Screen/Window (getDisplayMedia)**
   ```typescript
   const stream = await navigator.mediaDevices.getDisplayMedia({
     video: { displaySurface: "monitor" | "window" }
   })
   ```

3. **Video/Audio Files**
   ```typescript
   const video = document.createElement('video')
   video.src = filePath
   video.play()
   // Render via canvas.drawImage()
   ```

4. **Audio Input/Output**
   - Connected to WebAudio API context
   - Mixed in AudioEngine
   - Visualized in mixer UI

---

## 10. Edge Cases & Error Handling

### 10.1 Scene Deletion

**Precondition:** User deletes a scene

**Flow:**
1. Check if scene is active
   - If yes: Activate another scene first
   - If no: Proceed to delete
2. Find all scene items in that scene
3. Delete scene items (cascading)
4. Delete scene
5. Emit `scene:deleted` event
6. Broadcast to all connected clients

**Error Conditions:**
- Scene not found: Return 404
- Cascade delete fails: Rollback transaction, return 500

### 10.2 Source in Use (Delete)

**Precondition:** User deletes a source used in multiple scenes

**Flow:**
1. Query all scene items using this source
2. Return 409 with list of affected scenes
3. User gets dialog: "This source is used in X scenes. Remove from all?"
4. If confirmed: Delete all scene items, then delete source
5. Emit `source:deleted` and `sceneItem:deleted` events

### 10.3 Concurrent Edits

**Scenario:** Two users edit the same scene simultaneously

**Handling:**
1. Use ETag (SHA256 hash of scene state) for optimistic concurrency
2. Client includes `If-Match: etag` header in PUT request
3. Server compares: If ETag mismatch → return 409
4. Client reloads scene and re-applies edit
5. OR: Use last-write-wins if ETag not provided

### 10.4 Transform Out of Bounds

**Scenario:** User drags a source outside the scene bounds

**Handling:**
- Allow it; no hard bounds
- Render with clipping in canvas
- Show warning indicator if outside safe area
- Recommend moving back in-bounds for broadcast safety

### 10.5 OBS Scene Sync Conflict

**Scenario:** User has local scene named "Scene 1" and OBS has "Scene 1"

**Handling:**
- Do not auto-sync to avoid confusion
- UI shows two separate items in scene list:
  - "Local: Scene 1" (local scene)
  - "OBS: Scene 1" (from OBS, read-only or linkable)
- User can explicitly link: `linkObsScene(localSceneId, obsSceneName)`
- Linked scenes stay in sync for active scene switching

### 10.6 Mixer State Inconsistency

**Scenario:** Mixer gains saved to backend, but AudioContext lost (browser crash)

**Handling:**
1. Load mixer state from backend on startup
2. Reapply gains to AudioContext nodes
3. If AudioContext not initialized: Show "Audio not available" state
4. User clicks "Reinitialize Audio" → request permissions again

### 10.7 Widget Queue Overflow

**Scenario:** Alerts coming faster than they can be rendered

**Handling:**
- Queue has max size (e.g., 1000 items)
- When full: Remove oldest item or skip incoming item
- Show warning in UI: "Alert queue is full; some alerts will be skipped"
- User can manually flush queue or wait for playback

---

## 11. Testing Strategy

### 11.1 Unit Tests

- **CanvasEngine:** Coordinate transforms, hit detection, bounding boxes
- **SceneManager:** CRUD operations, validation
- **AnimationEngine:** Keyframe evaluation, interpolation
- **MixerState:** Gain application, level calculation

### 11.2 Integration Tests

- **API endpoints:** Test scene CRUD with database
- **State synchronization:** Create scene → load scene → verify data
- **Concurrency:** Simultaneous PUT requests → verify conflict handling
- **OBS sync:** Test scene linking and switching

### 11.3 End-to-End Tests

- Full workflow: Create scene → Add source → Transform → Render preview
- WebSocket real-time updates: Change scene → Verify broadcast to all clients
- Offline resilience: Edit offline → Sync when reconnected

---

## 12. Performance Considerations

### 12.1 Database

- Indices on frequently queried columns (timestamp, service, scene_id)
- Pagination for large scene lists (e.g., 50 items per page)
- JSON blob queries optimized with Drizzle (column extraction)

### 12.2 Frontend

- Virtual scrolling for large scene item lists
- Debounce transform updates (e.g., while dragging)
- Canvas rendering runs on RAF (requestAnimationFrame)
- WebSocket messages batched (not sent for every keystroke)

### 12.3 Rendering

- DOM elements reused; avoid creating/destroying widgets
- CSS transforms preferred over layout reflow
- Video/camera rendering: Consider hardware acceleration (WebGL if needed)

---

## 13. Migration Path & Backward Compatibility

### 13.1 Data Migration

**Before:** All state in React local state + `/api/settings` KV store  
**After:** All state in backend tables

**Migration script:**
```typescript
async function migrateWorkspaceState() {
  // 1. Load existing local scenes from /api/settings
  const localScenesJson = await getSetting("studio_local_state")
  const localScenes = JSON.parse(localScenesJson || "{}")
  
  // 2. For each local scene, insert into new scenes table
  for (const scene of localScenes.scenes || []) {
    await db.insert(scenes).values({
      id: scene.id || generateId(),
      name: scene.name,
      resolution: "1920x1080",
      backgroundColor: "#000000",
      createdAt: Date.now(),
      updatedAt: Date.now(),
    })
    
    // 3. Create scene items for each source in scene
    for (const item of scene.items || []) {
      await db.insert(sceneItems).values({
        id: item.id || generateId(),
        sceneId: scene.id,
        sourceId: item.sourceId,
        transform: item.transform,
        layerIndex: item.layerIndex || 0,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      })
    }
  }
}
```

### 13.2 API Versioning

If needed, version new APIs:
- `/api/v2/scenes` for new backend-driven API
- `/api/v1/scenes` for legacy local state (deprecated)

### 13.3 Feature Flags

Use feature flags during rollout:
- `enableBackendScenes: boolean` in settings
- If false: Use old local state behavior
- If true: Use new backend API

---

## 14. Assumption Statement

This design assumes:

1. **Backend availability:** The backend service is always reachable during normal operation. Brief network interruptions are handled with retry logic.

2. **SQLite performance:** SQLite is sufficient for a single-user (local) streaming tool. If multi-user is added later, migration to PostgreSQL would be straightforward (Drizzle supports both).

3. **Real-time requirements:** WebSocket updates are delivered within 100-500ms. This is acceptable for a UI state update tool (not a real-time gaming engine).

4. **User behavior:** Users do not edit the same scene from multiple browser tabs simultaneously. Conflict resolution is best-effort.

5. **Media capture:** Browser APIs (getUserMedia, getDisplayMedia) are available. For Electron, native modules would be used.

6. **OBS connectivity:** OBS Studio is running on the same local network with WebSocket enabled. Connection is not guaranteed; disconnected state is handled gracefully.

7. **Widget rendering:** Widgets are simple DOM elements (not requiring GPU acceleration). If WebGL rendering is needed later, architecture supports Canvas integration.

---

## 15. Technology Stack (Locked)

**Backend:**
- Runtime: Bun (TypeScript)
- Web Framework: Hono (Fastify-compatible)
- Database: SQLite with Drizzle ORM
- Validation: Zod
- Event System: Custom in-memory EventBus
- WebSocket: Native Hono WebSocket support

**Frontend:**
- Framework: React 19 (TypeScript)
- Build: Vite 8
- State: Zustand (lightweight store)
- Styling: TailwindCSS 4
- API Client: Native fetch with optimistic updates
- WebSocket: Native WebSocket API

**Shared:**
- Zod for runtime schema validation
- TypeScript for type safety across backend/frontend

---

## 16. Summary of File Changes

### Backend Changes

**New files:**
- `apps/server/src/services/scene-manager.ts`
- `apps/server/src/services/source-manager.ts`
- `apps/server/src/services/canvas-engine.ts`
- `apps/server/src/services/animation-engine.ts`
- `apps/server/src/services/audio-engine.ts`
- `apps/server/src/services/widget-registry.ts`
- `apps/server/src/services/persistence-service.ts`
- `apps/server/src/api/scenes.ts`
- `apps/server/src/api/sources.ts`

**Modified files:**
- `apps/server/src/db/schema.ts` - Add scene, source, sceneItem, etc. tables
- `apps/server/src/connectors/manager.ts` - Fix simulator mapping
- `apps/server/src/core/ws-hub.ts` - Add workspace event broadcasting
- `apps/server/src/index.ts` - Register new services and routes

**Migrations:**
- `apps/server/drizzle/migrations/00XX_add_workspace_schema.sql` (auto-generated)

### Frontend Changes

**New files:**
- `apps/web/src/stores/workspace-store.ts`
- `apps/web/src/services/api-client.ts`
- `apps/web/src/services/workspace-sync.ts`
- `apps/web/src/components/SceneEditor.tsx`
- `apps/web/src/components/SourceProperties.tsx`

**Modified files:**
- `apps/web/src/StudioWorkspace.tsx` - Replace local state with Zustand store
- `apps/web/src/OperationalPages.tsx` - Remove hardcoded demo data
- `apps/web/src/App.tsx` - Initialize workspace store

### Shared Changes

**Modified files:**
- `packages/shared/src/index.ts` - Add new Zod schemas for Scene, Source, etc.

---

## 17. Design Review Responses

*This section to be completed after design review. It will address any findings from the design review step.*

---

**Document End.**

Design ready for implementation handoff.
