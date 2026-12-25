import { useCallback, useEffect, useRef, useState, useMemo } from "react"
import "./Canvas.css"

// ============ Type Definitions ============

export type SceneResolution = "1920x1080" | "1080x1920" | "1280x720" | "custom"

export interface SceneItem {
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

export interface Scene {
  id: string
  name: string
  resolution: SceneResolution
  items: SceneItem[]
}

interface CanvasProps {
  scene: Scene
  selectedItemIds: string[]
  onSelectionChange: (ids: string[]) => void
  onItemsUpdate: (items: SceneItem[]) => void
  safeAreaVisible?: boolean
  snapToGrid?: boolean
}

interface DragState {
  itemId: string
  startX: number
  startY: number
  startItemX: number
  startItemY: number
  currentX?: number
  currentY?: number
}

interface ResizeState {
  itemId: string
  handle: ResizeHandle
  startX: number
  startY: number
  startWidth: number
  startHeight: number
  startItemX: number
  startItemY: number
  currentX?: number
  currentY?: number
}

interface RotateState {
  itemId: string
  startX: number
  startY: number
  startRotation: number
  centerX: number
  centerY: number
}

type ResizeHandle = "nw" | "n" | "ne" | "e" | "se" | "s" | "sw" | "w"

interface GeometryState {
  containerWidth: number
  containerHeight: number
  scaleX: number
  scaleY: number
  offsetX: number
  offsetY: number
  zoomLevel: number
  panX: number
  panY: number
}

// ============ Resolution Constants ============

const RESOLUTION_MAP: Record<SceneResolution, [number, number]> = {
  "1920x1080": [1920, 1080],
  "1080x1920": [1080, 1920],
  "1280x720": [1280, 720],
  "custom": [1920, 1080], // fallback
}

const SAFE_AREA_PERCENTAGE = 0.9 // 90% of canvas for safe area

// ============ Utility Functions ============

function getResolutionDimensions(resolution: SceneResolution): [number, number] {
  return RESOLUTION_MAP[resolution] || RESOLUTION_MAP["1920x1080"]
}

function calculateGeometry(containerWidth: number, containerHeight: number, sceneWidth: number, sceneHeight: number, zoomLevel: number, panX: number, panY: number): GeometryState {
  const availableWidth = containerWidth
  const availableHeight = containerHeight
  
  const aspectRatio = sceneWidth / sceneHeight
  const containerAspect = availableWidth / availableHeight
  
  let scaleX: number
  let scaleY: number
  let offsetX: number
  let offsetY: number
  
  if (containerAspect > aspectRatio) {
    // Container is wider, fit by height
    scaleY = (availableHeight / sceneHeight) * zoomLevel
    scaleX = scaleY
    offsetX = (availableWidth - sceneWidth * scaleX) / 2 + panX
    offsetY = (availableHeight - sceneHeight * scaleY) / 2 + panY
  } else {
    // Container is taller, fit by width
    scaleX = (availableWidth / sceneWidth) * zoomLevel
    scaleY = scaleX
    offsetX = (availableWidth - sceneWidth * scaleX) / 2 + panX
    offsetY = (availableHeight - sceneHeight * scaleY) / 2 + panY
  }
  
  return { containerWidth, containerHeight, scaleX, scaleY, offsetX, offsetY, zoomLevel, panX, panY }
}

function logicalToScreen(logicalX: number, logicalY: number, geometry: GeometryState): [number, number] {
  return [logicalX * geometry.scaleX + geometry.offsetX, logicalY * geometry.scaleY + geometry.offsetY]
}

function screenToLogical(screenX: number, screenY: number, geometry: GeometryState): [number, number] {
  return [(screenX - geometry.offsetX) / geometry.scaleX, (screenY - geometry.offsetY) / geometry.scaleY]
}

// ============ Canvas Component ============

export function Canvas(props: CanvasProps) {
  const { scene, selectedItemIds, onSelectionChange, onItemsUpdate, safeAreaVisible = true, snapToGrid = false } = props
  
  // Container and geometry
  const containerRef = useRef<HTMLDivElement>(null)
  const [containerSize, setContainerSize] = useState({ width: 1600, height: 900 })
  const [geometry, setGeometry] = useState<GeometryState>(() => {
    const [sceneWidth, sceneHeight] = getResolutionDimensions(scene.resolution)
    return calculateGeometry(1600, 900, sceneWidth, sceneHeight, 1, 0, 0)
  })
  
  // Interaction states
  const [dragState, setDragState] = useState<DragState | null>(null)
  const [resizeState, setResizeState] = useState<ResizeState | null>(null)
  const [rotateState, setRotateState] = useState<RotateState | null>(null)
  const [panMode, setPanMode] = useState(false)
  const [zoomLevel, setZoomLevel] = useState(1)
  const [panX, setPanX] = useState(0)
  const [panY, setPanY] = useState(0)
  
  const [hoveredItemId, setHoveredItemId] = useState<string | null>(null)
  
  // Debounced updates
  const updateTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const [sceneWidth, sceneHeight] = useMemo(() => getResolutionDimensions(scene.resolution), [scene.resolution])
  
  // Update geometry when container size or zoom/pan changes
  useEffect(() => {
    if (!containerRef.current) return
    const rect = containerRef.current.getBoundingClientRect()
    setContainerSize({ width: rect.width, height: rect.height })
  }, [])
  
  useEffect(() => {
    setGeometry(calculateGeometry(containerSize.width, containerSize.height, sceneWidth, sceneHeight, zoomLevel, panX, panY))
  }, [containerSize, sceneWidth, sceneHeight, zoomLevel, panX, panY])
  
  // Handle window resize
  useEffect(() => {
    const onResize = () => {
      if (!containerRef.current) return
      const rect = containerRef.current.getBoundingClientRect()
      setContainerSize({ width: rect.width, height: rect.height })
    }
    
    window.addEventListener("resize", onResize)
    return () => window.removeEventListener("resize", onResize)
  }, [])
  
  // Debounced update to parent
  const debouncedUpdate = useCallback((items: SceneItem[]) => {
    if (updateTimeoutRef.current) clearTimeout(updateTimeoutRef.current)
    updateTimeoutRef.current = setTimeout(() => {
      onItemsUpdate(items)
    }, 100)
  }, [onItemsUpdate])
  
  // Find item by ID
  const getItemById = useCallback((id: string): SceneItem | undefined => {
    return scene.items.find(item => item.id === id)
  }, [scene.items])
  
  // Update items
  const updateItems = useCallback((updater: (items: SceneItem[]) => SceneItem[]) => {
    const updated = updater(scene.items)
    debouncedUpdate(updated)
  }, [scene.items, debouncedUpdate])
  
  // ============ Selection ============
  
  const handleCanvasClick = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
    if (e.target !== e.currentTarget) return
    if (!(e.ctrlKey || e.metaKey)) {
      onSelectionChange([])
    }
  }, [onSelectionChange])
  
  const handleItemClick = useCallback((e: React.MouseEvent<HTMLDivElement>, itemId: string) => {
    e.stopPropagation()
    
    if (e.ctrlKey || e.metaKey) {
      onSelectionChange(
        selectedItemIds.includes(itemId)
          ? selectedItemIds.filter(id => id !== itemId)
          : [...selectedItemIds, itemId]
      )
    } else {
      onSelectionChange([itemId])
    }
  }, [selectedItemIds, onSelectionChange])
  
  // ============ Dragging ============
  
  const handleMouseMove = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
    const rect = containerRef.current?.getBoundingClientRect()
    if (!rect) return
    
    // Pan mode
    if (panMode && e.buttons === 4) {
      const deltaX = e.clientX - (panStartRef.current?.x || e.clientX)
      const deltaY = e.clientY - (panStartRef.current?.y || e.clientY)
      setPanX(prev => prev + deltaX)
      setPanY(prev => prev + deltaY)
      panStartRef.current = { x: e.clientX, y: e.clientY }
      return
    }
    
    // Dragging
    if (dragState) {
      const deltaX = e.clientX - dragState.startX
      const deltaY = e.clientY - dragState.startY
      
      const [logicalDeltaX, logicalDeltaY] = screenToLogical(deltaX, deltaY, geometry)
      const [logicalStartX, logicalStartY] = screenToLogical(0, 0, geometry)
      
      const moveX = logicalDeltaX - logicalStartX
      const moveY = logicalDeltaY - logicalStartY
      
      const snappedX = snapToGrid ? Math.round(dragState.startItemX + moveX) : dragState.startItemX + moveX
      const snappedY = snapToGrid ? Math.round(dragState.startItemY + moveY) : dragState.startItemY + moveY
      
      setDragState(prev => {
        if (!prev) return null
        return {
          ...prev,
          currentX: snappedX,
          currentY: snappedY,
        }
      })
      
      updateItems((items: SceneItem[]) => items.map((item: SceneItem) => 
        selectedItemIds.includes(item.id)
          ? { ...item, x: snappedX + (item.id === dragState.itemId ? 0 : item.x - dragState.startItemX), y: snappedY + (item.id === dragState.itemId ? 0 : item.y - dragState.startItemY) }
          : item
      ))
      
      return
    }
    
    // Resizing
    if (resizeState) {
      const item = getItemById(resizeState.itemId)
      if (!item) return
      
      const deltaX = e.clientX - resizeState.startX
      const deltaY = e.clientY - resizeState.startY
      
      const [logicalDeltaX, logicalDeltaY] = screenToLogical(deltaX, deltaY, geometry)
      const [logicalStartX, logicalStartY] = screenToLogical(0, 0, geometry)
      
      const moveX = logicalDeltaX - logicalStartX
      const moveY = logicalDeltaY - logicalStartY
      
      let newX = item.x
      let newY = item.y
      let newWidth = item.width
      let newHeight = item.height
      
      // Apply resize based on handle
      const handle = resizeState.handle
      if (handle.includes("w")) {
        newX = resizeState.startItemX + moveX
        newWidth = resizeState.startWidth - moveX
      }
      if (handle.includes("e")) {
        newWidth = resizeState.startWidth + moveX
      }
      if (handle.includes("n")) {
        newY = resizeState.startItemY + moveY
        newHeight = resizeState.startHeight - moveY
      }
      if (handle.includes("s")) {
        newHeight = resizeState.startHeight + moveY
      }
      
      // Minimum size
      newWidth = Math.max(10, newWidth)
      newHeight = Math.max(10, newHeight)
      
      setResizeState(prev => {
        if (!prev) return null
        return {
          ...prev,
          currentX: newX,
          currentY: newY,
        }
      })
      
      updateItems((items: SceneItem[]) => items.map((it: SceneItem) => it.id === resizeState.itemId ? { ...it, x: newX, y: newY, width: newWidth, height: newHeight } : it))
      
      return
    }
    
    // Rotating
    if (rotateState) {
      const rect = containerRef.current?.getBoundingClientRect()
      if (!rect) return
      
      const centerScreenX = rotateState.centerX + rect.left
      const centerScreenY = rotateState.centerY + rect.top
      
      const angle1 = Math.atan2(rotateState.startY - centerScreenY, rotateState.startX - centerScreenX)
      const angle2 = Math.atan2(e.clientY - centerScreenY, e.clientX - centerScreenX)
      const deltaAngle = ((angle2 - angle1) * 180) / Math.PI
      
      const newRotation = (rotateState.startRotation + deltaAngle) % 360
      
      updateItems((items: SceneItem[]) => items.map((it: SceneItem) => it.id === rotateState.itemId ? { ...it, rotation: newRotation } : it))
      
      return
    }
  }, [dragState, resizeState, rotateState, panMode, geometry, getItemById, selectedItemIds, snapToGrid, updateItems])
  
  const panStartRef = useRef<{ x: number; y: number } | null>(null)
  
  const handleMouseUp = useCallback(() => {
    setDragState(null)
    setResizeState(null)
    setRotateState(null)
    panStartRef.current = null
  }, [])
  
  // ============ Resizing ============
  
  const handleResizeHandleMouseDown = useCallback((e: React.MouseEvent<HTMLDivElement>, itemId: string, handle: ResizeHandle) => {
    if (e.button !== 0) return
    e.preventDefault()
    e.stopPropagation()
    
    const item = getItemById(itemId)
    if (!item || item.locked) return
    
    setResizeState({
      itemId,
      handle,
      startX: e.clientX,
      startY: e.clientY,
      startWidth: item.width,
      startHeight: item.height,
      startItemX: item.x,
      startItemY: item.y,
    })
  }, [getItemById])
  
  // ============ Rotating ============
  
  const handleRotateHandleMouseDown = useCallback((e: React.MouseEvent<HTMLDivElement>, itemId: string) => {
    if (e.button !== 0) return
    e.preventDefault()
    e.stopPropagation()
    
    const item = getItemById(itemId)
    if (!item || item.locked) return
    
    const [centerScreenX, centerScreenY] = logicalToScreen(item.x + item.width / 2, item.y + item.height / 2, geometry)
    const rect = containerRef.current?.getBoundingClientRect()
    if (!rect) return
    
    setRotateState({
      itemId,
      startX: e.clientX,
      startY: e.clientY,
      startRotation: item.rotation,
      centerX: centerScreenX - rect.left,
      centerY: centerScreenY - rect.top,
    })
  }, [getItemById, geometry])
  
  // ============ Keyboard Shortcuts ============
  
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onSelectionChange([])
      }
      
      if (e.key === "Delete" && selectedItemIds.length > 0) {
        e.preventDefault()
        updateItems(items => items.filter(item => !selectedItemIds.includes(item.id)))
        onSelectionChange([])
      }
      
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "d" && selectedItemIds.length > 0) {
        e.preventDefault()
        updateItems(items => {
          const newItems = [...items]
          selectedItemIds.forEach(id => {
            const item = items.find(it => it.id === id)
            if (item) {
              newItems.push({ ...item, id: crypto.randomUUID(), x: item.x + 10, y: item.y + 10 })
            }
          })
          return newItems
        })
      }
      
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "l" && selectedItemIds.length > 0) {
        e.preventDefault()
        updateItems(items => items.map(item => 
          selectedItemIds.includes(item.id) ? { ...item, locked: !item.locked } : item
        ))
      }
      
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "a") {
        e.preventDefault()
        onSelectionChange(scene.items.map(item => item.id))
      }
      
      if (e.key === "z" && selectedItemIds.length > 0) {
        e.preventDefault()
        setGeometry(prev => ({ ...prev, zoomLevel: 1, panX: 0, panY: 0 }))
        setZoomLevel(1)
        setPanX(0)
        setPanY(0)
      }
      
      // Arrow keys for movement
      if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.key) && selectedItemIds.length > 0) {
        e.preventDefault()
        const delta = e.shiftKey ? 10 : 1
        const moves: Record<string, [number, number]> = {
          "ArrowUp": [0, -delta],
          "ArrowDown": [0, delta],
          "ArrowLeft": [-delta, 0],
          "ArrowRight": [delta, 0],
        }
        const [dx, dy] = moves[e.key]
        updateItems(items => items.map(item =>
          selectedItemIds.includes(item.id) ? { ...item, x: item.x + dx, y: item.y + dy } : item
        ))
      }
    }
    
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [selectedItemIds, onSelectionChange, scene.items, updateItems])
  
  // ============ Zoom & Pan ============
  
  const handleWheel = useCallback((e: React.WheelEvent<HTMLDivElement>) => {
    if (!e.ctrlKey && !e.metaKey) return
    
    e.preventDefault()
    const delta = e.deltaY > 0 ? 0.9 : 1.1
    const newZoom = Math.max(0.01, Math.min(4, zoomLevel * delta))
    setZoomLevel(newZoom)
  }, [zoomLevel])
  
  const handleKeyDown = useCallback((e: KeyboardEvent) => {
    if (e.code === "Space") {
      setPanMode(true)
      e.preventDefault()
    }
  }, [])
  
  const handleKeyUp = useCallback((e: KeyboardEvent) => {
    if (e.code === "Space") {
      setPanMode(false)
    }
  }, [])
  
  useEffect(() => {
    window.addEventListener("keydown", handleKeyDown)
    window.addEventListener("keyup", handleKeyUp)
    return () => {
      window.removeEventListener("keydown", handleKeyDown)
      window.removeEventListener("keyup", handleKeyUp)
    }
  }, [handleKeyDown, handleKeyUp])
  
  // ============ Rendering ============
  
  return (
    <div
      ref={containerRef}
      className="canvas-container"
      onMouseMove={handleMouseMove}
      onMouseUp={handleMouseUp}
      onMouseLeave={handleMouseUp}
      onWheel={handleWheel}
      onClick={handleCanvasClick}
    >
      <div
        className="canvas-scene"
        style={{
          width: sceneWidth,
          height: sceneHeight,
          transform: `translate(${geometry.offsetX}px, ${geometry.offsetY}px) scale(${geometry.scaleX}, ${geometry.scaleY})`,
          transformOrigin: "0 0",
        }}
      >
        {/* Safe area guide */}
        {safeAreaVisible && (
          <div
            className="canvas-safe-area"
            style={{
              width: `${100 * SAFE_AREA_PERCENTAGE}%`,
              height: `${100 * SAFE_AREA_PERCENTAGE}%`,
              left: `${(100 * (1 - SAFE_AREA_PERCENTAGE)) / 2}%`,
              top: `${(100 * (1 - SAFE_AREA_PERCENTAGE)) / 2}%`,
            }}
          />
        )}
        
        {/* Scene items */}
        {scene.items.map(item => {
          const isSelected = selectedItemIds.includes(item.id)
          
          return (
            <div
              key={item.id}
              className={`canvas-item ${isSelected ? "selected" : ""} ${item.locked ? "locked" : ""} ${hoveredItemId === item.id ? "hovered" : ""}`}
              style={{
                left: item.x,
                top: item.y,
                width: item.width,
                height: item.height,
                opacity: item.visible ? item.opacity / 100 : 0.3,
                transform: `rotate(${item.rotation}deg)`,
                pointerEvents: item.locked ? "none" : "auto",
              }}
              onMouseDown={(e) => handleItemClick(e, item.id)}
              onMouseEnter={() => setHoveredItemId(item.id)}
              onMouseLeave={() => setHoveredItemId(null)}
              onContextMenu={(e) => e.preventDefault()}
            >
              {/* Item content preview */}
              <div className="canvas-item-content">
                {item.type === "text" && (
                  <div
                    style={{
                      fontSize: `${item.fontSize || 24}px`,
                      fontFamily: item.fontFamily || "Inter",
                      color: item.color || "#ffffff",
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                      whiteSpace: "nowrap",
                    }}
                  >
                    {item.text}
                  </div>
                )}
                {item.type === "shape" && (
                  <div
                    style={{
                      width: "100%",
                      height: "100%",
                      backgroundColor: item.color || "#666666",
                    }}
                  />
                )}
                {(item.type === "image" || item.type === "video") && (
                  <div
                    style={{
                      width: "100%",
                      height: "100%",
                      backgroundColor: "#333333",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      fontSize: "12px",
                      color: "#999999",
                    }}
                  >
                    {item.type}
                  </div>
                )}
                {item.type === "widget" && (
                  <div
                    style={{
                      width: "100%",
                      height: "100%",
                      backgroundColor: "#1a1a2e",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      fontSize: "11px",
                      color: "#64b5a6",
                    }}
                  >
                    {item.widgetKind}
                  </div>
                )}
              </div>
              
              {/* Selection handles */}
              {isSelected && !item.locked && (
                <>
                  {/* Resize handles */}
                  {["nw", "n", "ne", "e", "se", "s", "sw", "w"].map(handle => (
                    <div
                      key={handle}
                      className={`canvas-handle resize-handle ${handle}`}
                      onMouseDown={(e) => handleResizeHandleMouseDown(e, item.id, handle as ResizeHandle)}
                    />
                  ))}
                  
                  {/* Rotation handle */}
                  <div
                    className="canvas-handle rotation-handle"
                    onMouseDown={(e) => handleRotateHandleMouseDown(e, item.id)}
                  />
                </>
              )}
            </div>
          )
        })}
      </div>
      
      {/* Zoom level display */}
      <div className="canvas-zoom-display">
        {Math.round(zoomLevel * 100)}%
      </div>
    </div>
  )
}

export default Canvas
