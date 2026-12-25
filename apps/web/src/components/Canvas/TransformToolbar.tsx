import { useCallback, useMemo, useState } from "react"
import {
  Copy,
  Trash2,
  Lock,
  LockOpen,
  Eye,
  EyeOff,
  ChevronUp,
  ChevronDown,
  ArrowUp,
  ArrowDown,
  Square,
  Maximize2,
  AlignLeft,
  AlignCenter,
  AlignRight,
} from "lucide-react"
import type { SceneItem } from "./Canvas"
import "./TransformToolbar.css"

interface TransformToolbarProps {
  items: SceneItem[]
  selectedIds: string[]
  sceneWidth: number
  sceneHeight: number
  onItemsUpdate: (items: SceneItem[]) => void
  onSelectionChange: (ids: string[]) => void
}

export function TransformToolbar(props: TransformToolbarProps) {
  const { items, selectedIds, sceneWidth, sceneHeight, onItemsUpdate, onSelectionChange } = props
  
  const selectedItems = useMemo(() => {
    return items.filter(item => selectedIds.includes(item.id))
  }, [items, selectedIds])
  
  const [alignmentMode, setAlignmentMode] = useState<"selected" | "scene">("selected")
  
  if (selectedItems.length === 0) {
    return null
  }
  
  // Calculate average/first values for multi-select
  const firstItem = selectedItems[0]
  const avgX = Math.round(selectedItems.reduce((sum, item) => sum + item.x, 0) / selectedItems.length)
  const avgY = Math.round(selectedItems.reduce((sum, item) => sum + item.y, 0) / selectedItems.length)
  const avgRotation = Math.round(selectedItems.reduce((sum, item) => sum + item.rotation, 0) / selectedItems.length)
  const avgOpacity = Math.round(selectedItems.reduce((sum, item) => sum + item.opacity, 0) / selectedItems.length)
  
  const handleUpdateItems = useCallback((updater: (items: SceneItem[]) => SceneItem[]) => {
    onItemsUpdate(updater(items))
  }, [items, onItemsUpdate])
  
  const handleInputChange = useCallback((field: keyof Pick<SceneItem, "x" | "y" | "width" | "height" | "rotation" | "opacity">, value: number) => {
    handleUpdateItems(currentItems =>
      currentItems.map(item =>
        selectedIds.includes(item.id)
          ? { ...item, [field]: value }
          : item
      )
    )
  }, [selectedIds, handleUpdateItems])
  
  const handleDelete = useCallback(() => {
    handleUpdateItems(currentItems =>
      currentItems.filter(item => !selectedIds.includes(item.id))
    )
    onSelectionChange([])
  }, [selectedIds, handleUpdateItems, onSelectionChange])
  
  const handleDuplicate = useCallback(() => {
    handleUpdateItems(currentItems => {
      const newItems = [...currentItems]
      selectedItems.forEach(item => {
        newItems.push({
          ...item,
          id: crypto.randomUUID(),
          x: item.x + 10,
          y: item.y + 10,
        })
      })
      return newItems
    })
  }, [selectedItems, handleUpdateItems])
  
  const handleToggleLock = useCallback(() => {
    const allLocked = selectedItems.every(item => item.locked)
    handleUpdateItems(currentItems =>
      currentItems.map(item =>
        selectedIds.includes(item.id)
          ? { ...item, locked: !allLocked }
          : item
      )
    )
  }, [selectedItems, selectedIds, handleUpdateItems])
  
  const handleToggleVisibility = useCallback(() => {
    const allVisible = selectedItems.every(item => item.visible)
    handleUpdateItems(currentItems =>
      currentItems.map(item =>
        selectedIds.includes(item.id)
          ? { ...item, visible: !allVisible }
          : item
      )
    )
  }, [selectedItems, selectedIds, handleUpdateItems])
  
  const handleReorder = useCallback((direction: "up" | "down" | "top" | "bottom") => {
    handleUpdateItems(currentItems => {
      const newItems = [...currentItems]
      const selectedIndices = newItems
        .map((item, idx) => (selectedIds.includes(item.id) ? idx : -1))
        .filter(idx => idx !== -1)
        .sort((a, b) => a - b)
      
      if (direction === "up") {
        selectedIndices.forEach(idx => {
          if (idx > 0) {
            [newItems[idx], newItems[idx - 1]] = [newItems[idx - 1], newItems[idx]]
          }
        })
      } else if (direction === "down") {
        selectedIndices.reverse().forEach(idx => {
          if (idx < newItems.length - 1) {
            [newItems[idx], newItems[idx + 1]] = [newItems[idx + 1], newItems[idx]]
          }
        })
      } else if (direction === "top") {
        const itemsToMove = selectedIndices.map(idx => newItems[idx])
        const remaining = newItems.filter((_, idx) => !selectedIndices.includes(idx))
        return [...itemsToMove, ...remaining]
      } else if (direction === "bottom") {
        const itemsToMove = selectedIndices.map(idx => newItems[idx])
        const remaining = newItems.filter((_, idx) => !selectedIndices.includes(idx))
        return [...remaining, ...itemsToMove]
      }
      
      return newItems
    })
  }, [selectedIds, handleUpdateItems])
  
  const handleAlign = useCallback((alignment: "left" | "center" | "right" | "top" | "middle" | "bottom") => {
    if (selectedItems.length <= 1) return
    
    const reference = alignmentMode === "scene"
      ? { minX: 0, minY: 0, maxX: sceneWidth, maxY: sceneHeight, centerX: sceneWidth / 2, centerY: sceneHeight / 2 }
      : {
          minX: Math.min(...selectedItems.map(item => item.x)),
          minY: Math.min(...selectedItems.map(item => item.y)),
          maxX: Math.max(...selectedItems.map(item => item.x + item.width)),
          maxY: Math.max(...selectedItems.map(item => item.y + item.height)),
          centerX: (Math.min(...selectedItems.map(item => item.x)) + Math.max(...selectedItems.map(item => item.x + item.width))) / 2,
          centerY: (Math.min(...selectedItems.map(item => item.y)) + Math.max(...selectedItems.map(item => item.y + item.height))) / 2,
        }
    
    handleUpdateItems(currentItems =>
      currentItems.map(item => {
        if (!selectedIds.includes(item.id)) return item
        
        switch (alignment) {
          case "left":
            return { ...item, x: reference.minX }
          case "center":
            return { ...item, x: reference.centerX - item.width / 2 }
          case "right":
            return { ...item, x: reference.maxX - item.width }
          case "top":
            return { ...item, y: reference.minY }
          case "middle":
            return { ...item, y: reference.centerY - item.height / 2 }
          case "bottom":
            return { ...item, y: reference.maxY - item.height }
          default:
            return item
        }
      })
    )
  }, [selectedItems, selectedIds, alignmentMode, sceneWidth, sceneHeight, handleUpdateItems])
  
  const allLocked = selectedItems.every(item => item.locked)
  const allVisible = selectedItems.every(item => item.visible)
  
  return (
    <div className="transform-toolbar">
      <div className="toolbar-section">
        <h3 className="toolbar-title">Transform</h3>
      </div>
      
      {/* Position inputs */}
      <div className="toolbar-section">
        <label className="toolbar-label">Position</label>
        <div className="input-group">
          <div className="input-row">
            <span className="input-prefix">X</span>
            <input
              type="number"
              className="toolbar-input"
              value={avgX}
              onChange={(e) => handleInputChange("x", parseInt(e.target.value) || 0)}
            />
          </div>
          <div className="input-row">
            <span className="input-prefix">Y</span>
            <input
              type="number"
              className="toolbar-input"
              value={avgY}
              onChange={(e) => handleInputChange("y", parseInt(e.target.value) || 0)}
            />
          </div>
        </div>
      </div>
      
      {/* Size inputs */}
      <div className="toolbar-section">
        <label className="toolbar-label">Size</label>
        <div className="input-group">
          <div className="input-row">
            <span className="input-prefix">W</span>
            <input
              type="number"
              className="toolbar-input"
              value={Math.round(firstItem.width)}
              onChange={(e) => handleInputChange("width", parseInt(e.target.value) || 10)}
            />
          </div>
          <div className="input-row">
            <span className="input-prefix">H</span>
            <input
              type="number"
              className="toolbar-input"
              value={Math.round(firstItem.height)}
              onChange={(e) => handleInputChange("height", parseInt(e.target.value) || 10)}
            />
          </div>
        </div>
      </div>
      
      {/* Rotation input */}
      <div className="toolbar-section">
        <label className="toolbar-label">Rotation</label>
        <div className="input-row">
          <input
            type="number"
            className="toolbar-input"
            min="0"
            max="360"
            value={avgRotation}
            onChange={(e) => handleInputChange("rotation", parseInt(e.target.value) || 0)}
          />
          <span className="input-suffix">°</span>
        </div>
      </div>
      
      {/* Opacity slider */}
      <div className="toolbar-section">
        <label className="toolbar-label">Opacity</label>
        <div className="input-row">
          <input
            type="range"
            className="toolbar-slider"
            min="0"
            max="100"
            value={avgOpacity}
            onChange={(e) => handleInputChange("opacity", parseInt(e.target.value))}
          />
          <span className="input-suffix">{avgOpacity}%</span>
        </div>
      </div>
      
      {/* Lock/Visibility toggles */}
      <div className="toolbar-section">
        <div className="button-group">
          <button
            className={`toolbar-button ${allLocked ? "active" : ""}`}
            onClick={handleToggleLock}
            title={allLocked ? "Unlock" : "Lock"}
          >
            {allLocked ? <Lock size={16} /> : <LockOpen size={16} />}
          </button>
          
          <button
            className={`toolbar-button ${allVisible ? "active" : ""}`}
            onClick={handleToggleVisibility}
            title={allVisible ? "Hide" : "Show"}
          >
            {allVisible ? <Eye size={16} /> : <EyeOff size={16} />}
          </button>
        </div>
      </div>
      
      {/* Layer ordering */}
      <div className="toolbar-section">
        <label className="toolbar-label">Layer Order</label>
        <div className="button-group">
          <button
            className="toolbar-button"
            onClick={() => handleReorder("up")}
            title="Move up"
          >
            <ChevronUp size={16} />
          </button>
          
          <button
            className="toolbar-button"
            onClick={() => handleReorder("down")}
            title="Move down"
          >
            <ChevronDown size={16} />
          </button>
          
          <button
            className="toolbar-button"
            onClick={() => handleReorder("top")}
            title="Move to top"
          >
            <ArrowUp size={16} />
          </button>
          
          <button
            className="toolbar-button"
            onClick={() => handleReorder("bottom")}
            title="Move to bottom"
          >
            <ArrowDown size={16} />
          </button>
        </div>
      </div>
      
      {/* Alignment */}
      <div className="toolbar-section">
        <label className="toolbar-label">Align</label>
        <div className="button-group">
          <button
            className="toolbar-button"
            onClick={() => handleAlign("left")}
            title="Align left"
          >
            <AlignLeft size={16} />
          </button>
          
          <button
            className="toolbar-button"
            onClick={() => handleAlign("center")}
            title="Align center"
          >
            <AlignCenter size={16} />
          </button>
          
          <button
            className="toolbar-button"
            onClick={() => handleAlign("right")}
            title="Align right"
          >
            <AlignRight size={16} />
          </button>
          
          <button
            className="toolbar-button"
            onClick={() => handleAlign("top")}
            title="Align top"
          >
            ⬆
          </button>
          
          <button
            className="toolbar-button"
            onClick={() => handleAlign("middle")}
            title="Align middle"
          >
            ⇧
          </button>
          
          <button
            className="toolbar-button"
            onClick={() => handleAlign("bottom")}
            title="Align bottom"
          >
            ⬇
          </button>
        </div>
      </div>
      
      {/* Alignment reference */}
      <div className="toolbar-section">
        <div className="button-group">
          <button
            className={`toolbar-button ${alignmentMode === "selected" ? "active" : ""}`}
            onClick={() => setAlignmentMode("selected")}
            title="Align to selection"
          >
            <Square size={14} />
          </button>
          
          <button
            className={`toolbar-button ${alignmentMode === "scene" ? "active" : ""}`}
            onClick={() => setAlignmentMode("scene")}
            title="Align to scene"
          >
            <Maximize2 size={14} />
          </button>
        </div>
      </div>
      
      {/* Actions */}
      <div className="toolbar-section">
        <div className="button-group">
          <button
            className="toolbar-button"
            onClick={handleDuplicate}
            title="Duplicate (Ctrl+D)"
          >
            <Copy size={16} />
          </button>
          
          <button
            className="toolbar-button toolbar-button-danger"
            onClick={handleDelete}
            title="Delete (Delete)"
          >
            <Trash2 size={16} />
          </button>
        </div>
      </div>
      
      {/* Info */}
      <div className="toolbar-section">
        <div className="toolbar-info">
          {selectedIds.length} item{selectedIds.length !== 1 ? "s" : ""} selected
        </div>
      </div>
    </div>
  )
}

export default TransformToolbar
