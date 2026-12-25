import { useCallback, useState, useMemo } from "react"
import {
  Plus,
  Eye,
  EyeOff,
  Lock,
  LockOpen,
  Trash2,
  Copy,
} from "lucide-react"
import { Canvas, type Scene, type SceneItem } from "./Canvas"
import { TransformToolbar } from "./TransformToolbar"
import "./SceneEditor.css"

interface SceneEditorProps {
  scenes: Scene[]
  selectedSceneId: string
  onScenesChange: (scenes: Scene[]) => void
  onSelectedSceneChange: (id: string) => void
  onAddSource?: () => void
}

/**
 * SceneEditor - Full-featured scene editing interface
 * Combines Canvas, TransformToolbar, and scene management
 */
export function SceneEditor(props: SceneEditorProps) {
  const { scenes, selectedSceneId, onScenesChange, onSelectedSceneChange } = props

  const selectedScene = useMemo(
    () => scenes.find(s => s.id === selectedSceneId),
    [scenes, selectedSceneId]
  )

  const [selectedItemIds, setSelectedItemIds] = useState<string[]>([])

  // Update items in current scene
  const handleItemsUpdate = useCallback((items: SceneItem[]) => {
    if (!selectedScene) return

    onScenesChange(
      scenes.map(scene =>
        scene.id === selectedSceneId
          ? { ...scene, items }
          : scene
      )
    )
  }, [scenes, selectedSceneId, selectedScene, onScenesChange])

  // Add new source to current scene
  const handleAddSource = useCallback(() => {
    if (!selectedScene) return

    const newItem: SceneItem = {
      id: crypto.randomUUID(),
      name: "New Source",
      type: "text",
      x: 50,
      y: 50,
      width: 200,
      height: 100,
      rotation: 0,
      opacity: 100,
      visible: true,
      locked: false,
      text: "New Source",
      fontSize: 24,
      fontFamily: "Inter",
      color: "#ffffff",
      sizingMode: "fixed",
    }

    handleItemsUpdate([...selectedScene.items, newItem])
    setSelectedItemIds([newItem.id])
  }, [selectedScene, handleItemsUpdate])

  // Add new scene
  const handleAddScene = useCallback(() => {
    const newScene: Scene = {
      id: crypto.randomUUID(),
      name: `Scene ${scenes.length + 1}`,
      resolution: "1920x1080",
      items: [],
    }

    onScenesChange([...scenes, newScene])
    onSelectedSceneChange(newScene.id)
  }, [scenes, onScenesChange, onSelectedSceneChange])

  // Delete current scene
  const handleDeleteScene = useCallback(() => {
    if (scenes.length <= 1) return

    const index = scenes.findIndex(s => s.id === selectedSceneId)
    const newScenes = scenes.filter(s => s.id !== selectedSceneId)

    onScenesChange(newScenes)
    onSelectedSceneChange(newScenes[Math.max(0, index - 1)].id)
    setSelectedItemIds([])
  }, [scenes, selectedSceneId, onScenesChange, onSelectedSceneChange])

  // Duplicate current scene
  const handleDuplicateScene = useCallback(() => {
    if (!selectedScene) return

    const newScene: Scene = {
      id: crypto.randomUUID(),
      name: `${selectedScene.name} copy`,
      resolution: selectedScene.resolution,
      items: selectedScene.items.map(item => ({
        ...item,
        id: crypto.randomUUID(),
      })),
    }

    onScenesChange([...scenes, newScene])
    onSelectedSceneChange(newScene.id)
  }, [scenes, selectedScene, onScenesChange, onSelectedSceneChange])

  // Toggle visibility of selected items
  const handleToggleVisibility = useCallback(() => {
    if (!selectedScene) return

    const allVisible = selectedItemIds.every(id =>
      selectedScene.items.find(item => item.id === id)?.visible
    )

    handleItemsUpdate(
      selectedScene.items.map(item =>
        selectedItemIds.includes(item.id)
          ? { ...item, visible: !allVisible }
          : item
      )
    )
  }, [selectedScene, selectedItemIds, handleItemsUpdate])

  // Toggle lock on selected items
  const handleToggleLock = useCallback(() => {
    if (!selectedScene) return

    const allLocked = selectedItemIds.every(id =>
      selectedScene.items.find(item => item.id === id)?.locked
    )

    handleItemsUpdate(
      selectedScene.items.map(item =>
        selectedItemIds.includes(item.id)
          ? { ...item, locked: !allLocked }
          : item
      )
    )
  }, [selectedScene, selectedItemIds, handleItemsUpdate])

  // Delete selected items
  const handleDeleteItems = useCallback(() => {
    if (!selectedScene) return

    handleItemsUpdate(
      selectedScene.items.filter(item => !selectedItemIds.includes(item.id))
    )
    setSelectedItemIds([])
  }, [selectedScene, selectedItemIds, handleItemsUpdate])

  // Rename scene
  const handleRenameScene = useCallback((name: string) => {
    onScenesChange(
      scenes.map(scene =>
        scene.id === selectedSceneId
          ? { ...scene, name }
          : scene
      )
    )
  }, [scenes, selectedSceneId, onScenesChange])

  if (!selectedScene) {
    return (
      <div className="scene-editor-empty">
        <div className="scene-editor-empty-content">
          <h2>No Scene Selected</h2>
          <p>Create or select a scene to get started</p>
          <button className="scene-editor-empty-button" onClick={handleAddScene}>
            <Plus size={16} />
            Create Scene
          </button>
        </div>
      </div>
    )
  }

  const allVisible = selectedItemIds.length > 0 && selectedItemIds.every(id =>
    selectedScene.items.find(item => item.id === id)?.visible
  )

  const allLocked = selectedItemIds.length > 0 && selectedItemIds.every(id =>
    selectedScene.items.find(item => item.id === id)?.locked
  )

  return (
    <div className="scene-editor">
      {/* Top toolbar */}
      <div className="scene-editor-toolbar">
        <div className="scene-editor-toolbar-left">
          <div className="scene-editor-title">
            <input
              type="text"
              className="scene-editor-scene-name"
              value={selectedScene.name}
              onChange={(e) => handleRenameScene(e.target.value)}
              title="Scene name"
            />
            <span className="scene-editor-resolution">
              {selectedScene.resolution === "1920x1080" && "Full HD"}
              {selectedScene.resolution === "1080x1920" && "Portrait"}
              {selectedScene.resolution === "1280x720" && "HD"}
              {selectedScene.resolution === "custom" && "Custom"}
            </span>
          </div>
        </div>

        <div className="scene-editor-toolbar-right">
          <button
            className="scene-editor-toolbar-button"
            onClick={handleAddSource}
            title="Add source (Ctrl+Shift+A)"
          >
            <Plus size={16} />
          </button>

          {selectedItemIds.length > 0 && (
            <>
              <button
                className="scene-editor-toolbar-button"
                onClick={handleToggleVisibility}
                title={allVisible ? "Hide" : "Show"}
              >
                {allVisible ? <Eye size={16} /> : <EyeOff size={16} />}
              </button>

              <button
                className="scene-editor-toolbar-button"
                onClick={handleToggleLock}
                title={allLocked ? "Unlock" : "Lock"}
              >
                {allLocked ? <Lock size={16} /> : <LockOpen size={16} />}
              </button>

              <button
                className="scene-editor-toolbar-button scene-editor-toolbar-button-danger"
                onClick={handleDeleteItems}
                title="Delete"
              >
                <Trash2 size={16} />
              </button>
            </>
          )}

          <div className="scene-editor-toolbar-divider" />

          <button
            className="scene-editor-toolbar-button"
            onClick={handleDuplicateScene}
            title="Duplicate scene"
          >
            <Copy size={16} />
          </button>

          <button
            className="scene-editor-toolbar-button scene-editor-toolbar-button-danger"
            onClick={handleDeleteScene}
            disabled={scenes.length <= 1}
            title={scenes.length <= 1 ? "Cannot delete last scene" : "Delete scene"}
          >
            <Trash2 size={16} />
          </button>
        </div>
      </div>

      {/* Main canvas area */}
      <div className="scene-editor-canvas-wrapper">
        <Canvas
          scene={selectedScene}
          selectedItemIds={selectedItemIds}
          onSelectionChange={setSelectedItemIds}
          onItemsUpdate={handleItemsUpdate}
          safeAreaVisible={true}
          snapToGrid={false}
        />
      </div>

      {/* Scene panel and properties */}
      <div className="scene-editor-panels">
        {/* Scenes panel */}
        <div className="scene-editor-panel">
          <div className="scene-editor-panel-header">
            <h3>Scenes</h3>
            <button
              className="scene-editor-panel-button"
              onClick={handleAddScene}
              title="Add scene"
            >
              <Plus size={14} />
            </button>
          </div>

          <div className="scene-editor-panel-list">
            {scenes.map((scene) => (
              <button
                key={scene.id}
                className={`scene-editor-list-item ${selectedSceneId === scene.id ? "active" : ""}`}
                onClick={() => onSelectedSceneChange(scene.id)}
              >
                <span className="scene-editor-list-item-name">{scene.name}</span>
                <span className="scene-editor-list-item-count">{scene.items.length}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Sources panel */}
        <div className="scene-editor-panel">
          <div className="scene-editor-panel-header">
            <h3>Sources</h3>
            <button
              className="scene-editor-panel-button"
              onClick={handleAddSource}
              title="Add source"
            >
              <Plus size={14} />
            </button>
          </div>

          <div className="scene-editor-panel-list">
            {selectedScene.items.length === 0 ? (
              <div className="scene-editor-empty-list">No sources</div>
            ) : (
              selectedScene.items.map((item) => (
                <button
                  key={item.id}
                  className={`scene-editor-list-item ${selectedItemIds.includes(item.id) ? "active" : ""}`}
                  onClick={() => setSelectedItemIds([item.id])}
                >
                  <span className="scene-editor-list-item-name">{item.name}</span>
                  <span className="scene-editor-list-item-type">{item.type}</span>
                </button>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Transform toolbar */}
      {selectedItemIds.length > 0 && (
        <TransformToolbar
          items={selectedScene.items}
          selectedIds={selectedItemIds}
          sceneWidth={1920}
          sceneHeight={1080}
          onItemsUpdate={handleItemsUpdate}
          onSelectionChange={setSelectedItemIds}
        />
      )}
    </div>
  )
}

export default SceneEditor
