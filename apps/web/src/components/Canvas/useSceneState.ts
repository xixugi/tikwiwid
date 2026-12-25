import { useCallback, useRef, useState } from "react"
import type { Scene, SceneItem } from "./Canvas"

export const HISTORY_LIMIT = 50

interface HistoryState {
  scenes: Scene[]
  selectedSceneId: string
  selectedItemIds: string[]
}

interface UseSceneStateOptions {
  initialScenes: Scene[]
  initialSelectedScene: string
}

/**
 * Advanced scene state management hook
 * Provides: undo/redo, grouping, alignment, distribution
 */
export function useSceneState(options: UseSceneStateOptions) {
  const { initialScenes, initialSelectedScene } = options

  // Current state
  const [scenes, setScenes] = useState<Scene[]>(initialScenes)
  const [selectedSceneId, setSelectedSceneId] = useState(initialSelectedScene)
  const [selectedItemIds, setSelectedItemIds] = useState<string[]>([])

  // History management
  const historyStackRef = useRef<HistoryState[]>([])
  const redoStackRef = useRef<HistoryState[]>([])

  const currentScene = scenes.find(s => s.id === selectedSceneId)

  // ============ History Management ============

  const pushHistory = useCallback(() => {
    historyStackRef.current = [
      ...historyStackRef.current.slice(-(HISTORY_LIMIT - 1)),
      { scenes, selectedSceneId, selectedItemIds },
    ]
    redoStackRef.current = []
  }, [scenes, selectedSceneId, selectedItemIds])

  const undo = useCallback(() => {
    const previousState = historyStackRef.current.pop()
    if (!previousState) return

    redoStackRef.current.push({ scenes, selectedSceneId, selectedItemIds })
    setScenes(previousState.scenes)
    setSelectedSceneId(previousState.selectedSceneId)
    setSelectedItemIds(previousState.selectedItemIds)
  }, [scenes, selectedSceneId, selectedItemIds])

  const redo = useCallback(() => {
    const nextState = redoStackRef.current.pop()
    if (!nextState) return

    historyStackRef.current.push({ scenes, selectedSceneId, selectedItemIds })
    setScenes(nextState.scenes)
    setSelectedSceneId(nextState.selectedSceneId)
    setSelectedItemIds(nextState.selectedItemIds)
  }, [scenes, selectedSceneId, selectedItemIds])

  const canUndo = historyStackRef.current.length > 0
  const canRedo = redoStackRef.current.length > 0

  // ============ Scene Management ============

  const updateScenes = useCallback((updater: (scenes: Scene[]) => Scene[]) => {
    pushHistory()
    setScenes(updater)
  }, [pushHistory])

  const addScene = useCallback(() => {
    const newScene: Scene = {
      id: crypto.randomUUID(),
      name: `Scene ${scenes.length + 1}`,
      resolution: "1920x1080",
      items: [],
    }
    updateScenes(prev => [...prev, newScene])
    setSelectedSceneId(newScene.id)
    setSelectedItemIds([])
  }, [scenes.length, updateScenes])

  const deleteScene = useCallback((sceneId: string) => {
    if (scenes.length <= 1) return
    const index = scenes.findIndex(s => s.id === sceneId)
    updateScenes(prev => prev.filter(s => s.id !== sceneId))
    setSelectedSceneId(scenes[Math.max(0, index - 1)].id)
    setSelectedItemIds([])
  }, [scenes, updateScenes])

  const duplicateScene = useCallback((sceneId: string) => {
    const scene = scenes.find(s => s.id === sceneId)
    if (!scene) return

    const newScene: Scene = {
      id: crypto.randomUUID(),
      name: `${scene.name} copy`,
      resolution: scene.resolution,
      items: scene.items.map(item => ({
        ...item,
        id: crypto.randomUUID(),
      })),
    }
    updateScenes(prev => [...prev, newScene])
    setSelectedSceneId(newScene.id)
  }, [scenes, updateScenes])

  // ============ Item Management ============

  const updateItems = useCallback((sceneId: string, updater: (items: SceneItem[]) => SceneItem[]) => {
    pushHistory()
    setScenes(prev =>
      prev.map(scene =>
        scene.id === sceneId
          ? { ...scene, items: updater(scene.items) }
          : scene
      )
    )
  }, [pushHistory])

  const addItem = useCallback((sceneId: string, item: SceneItem) => {
    updateItems(sceneId, items => [...items, item])
  }, [updateItems])

  const deleteItems = useCallback((sceneId: string, itemIds: string[]) => {
    updateItems(sceneId, items =>
      items.filter(item => !itemIds.includes(item.id))
    )
  }, [updateItems])

  const duplicateItems = useCallback((sceneId: string, itemIds: string[]) => {
    updateItems(sceneId, items => {
      const newItems = [...items]
      itemIds.forEach(id => {
        const item = items.find(it => it.id === id)
        if (item) {
          newItems.push({
            ...item,
            id: crypto.randomUUID(),
            x: item.x + 10,
            y: item.y + 10,
          })
        }
      })
      return newItems
    })
  }, [updateItems])

  // ============ Selection Management ============

  const selectItems = useCallback((itemIds: string[]) => {
    setSelectedItemIds(itemIds)
  }, [])

  const toggleItemSelection = useCallback((itemId: string) => {
    setSelectedItemIds(prev =>
      prev.includes(itemId)
        ? prev.filter(id => id !== itemId)
        : [...prev, itemId]
    )
  }, [])

  const selectAllItems = useCallback(() => {
    if (!currentScene) return
    setSelectedItemIds(currentScene.items.map(item => item.id))
  }, [currentScene])

  // ============ Transform Operations ============

  const setItemVisibility = useCallback((sceneId: string, itemIds: string[], visible: boolean) => {
    updateItems(sceneId, items =>
      items.map(item =>
        itemIds.includes(item.id) ? { ...item, visible } : item
      )
    )
  }, [updateItems])

  const setItemLock = useCallback((sceneId: string, itemIds: string[], locked: boolean) => {
    updateItems(sceneId, items =>
      items.map(item =>
        itemIds.includes(item.id) ? { ...item, locked } : item
      )
    )
  }, [updateItems])

  // ============ Alignment ============

  const alignItems = useCallback(
    (sceneId: string, itemIds: string[], alignment: "left" | "center" | "right" | "top" | "middle" | "bottom", reference: "selection" | "scene" = "selection") => {
      if (!currentScene || itemIds.length === 1) return

      const items = currentScene.items
      const selectedItems = items.filter(item => itemIds.includes(item.id))

      if (selectedItems.length === 0) return

      const sceneWidth = 1920
      const sceneHeight = 1080

      const ref = reference === "scene"
        ? {
            minX: 0,
            minY: 0,
            maxX: sceneWidth,
            maxY: sceneHeight,
            centerX: sceneWidth / 2,
            centerY: sceneHeight / 2,
          }
        : {
            minX: Math.min(...selectedItems.map(item => item.x)),
            minY: Math.min(...selectedItems.map(item => item.y)),
            maxX: Math.max(...selectedItems.map(item => item.x + item.width)),
            maxY: Math.max(...selectedItems.map(item => item.y + item.height)),
            centerX: (Math.min(...selectedItems.map(item => item.x)) + Math.max(...selectedItems.map(item => item.x + item.width))) / 2,
            centerY: (Math.min(...selectedItems.map(item => item.y)) + Math.max(...selectedItems.map(item => item.y + item.height))) / 2,
          }

      updateItems(sceneId, all =>
        all.map(item => {
          if (!itemIds.includes(item.id)) return item

          switch (alignment) {
            case "left":
              return { ...item, x: ref.minX }
            case "center":
              return { ...item, x: ref.centerX - item.width / 2 }
            case "right":
              return { ...item, x: ref.maxX - item.width }
            case "top":
              return { ...item, y: ref.minY }
            case "middle":
              return { ...item, y: ref.centerY - item.height / 2 }
            case "bottom":
              return { ...item, y: ref.maxY - item.height }
            default:
              return item
          }
        })
      )
    },
    [currentScene, updateItems]
  )

  // ============ Distribution ============

  const distributeItems = useCallback(
    (sceneId: string, itemIds: string[], type: "horizontal" | "vertical") => {
      if (!currentScene || itemIds.length < 2) return

      const items = currentScene.items
      const selectedItems = items
        .map((item, idx) => (itemIds.includes(item.id) ? { ...item, _idx: idx } : null))
        .filter((item): item is (SceneItem & { _idx: number }) => item !== null)
        .sort((a, b) => a._idx - b._idx)

      if (selectedItems.length < 2) return

      const positions = selectedItems.map(item =>
        type === "horizontal"
          ? item.x + item.width / 2
          : item.y + item.height / 2
      )

      const minPos = Math.min(...positions)
      const maxPos = Math.max(...positions)
      const totalSpace = maxPos - minPos
      const spacing = totalSpace / (selectedItems.length - 1)

      updateItems(sceneId, all =>
        all.map((item, idx) => {
          const selectedIdx = selectedItems.findIndex(s => s._idx === idx)
          if (selectedIdx === -1) return item

          if (type === "horizontal") {
            return {
              ...item,
              x: minPos + spacing * selectedIdx - item.width / 2,
            }
          } else {
            return {
              ...item,
              y: minPos + spacing * selectedIdx - item.height / 2,
            }
          }
        })
      )
    },
    [currentScene, updateItems]
  )

  // ============ Grouping (Basic) ============

  const groupItems = useCallback((sceneId: string, itemIds: string[]) => {
    const groupId = crypto.randomUUID()
    updateItems(sceneId, items =>
      items.map(item =>
        itemIds.includes(item.id) ? { ...item, groupId } : item
      )
    )
    return groupId
  }, [updateItems])

  const ungroupItems = useCallback((sceneId: string, itemIds: string[]) => {
    updateItems(sceneId, items =>
      items.map(item =>
        itemIds.includes(item.id) ? { ...item, groupId: undefined } : item
      )
    )
  }, [updateItems])

  // ============ Reordering ============

  const raiseItem = useCallback((sceneId: string, itemIds: string[]) => {
    updateItems(sceneId, items => {
      const result = [...items]
      itemIds.forEach(id => {
        const idx = result.findIndex(item => item.id === id)
        if (idx < result.length - 1) {
          [result[idx], result[idx + 1]] = [result[idx + 1], result[idx]]
        }
      })
      return result
    })
  }, [updateItems])

  const lowerItem = useCallback((sceneId: string, itemIds: string[]) => {
    updateItems(sceneId, items => {
      const result = [...items]
      itemIds.reverse().forEach(id => {
        const idx = result.findIndex(item => item.id === id)
        if (idx > 0) {
          [result[idx], result[idx - 1]] = [result[idx - 1], result[idx]]
        }
      })
      return result
    })
  }, [updateItems])

  const raiseToTop = useCallback((sceneId: string, itemIds: string[]) => {
    updateItems(sceneId, items => {
      const toMove = items.filter(item => itemIds.includes(item.id))
      const remaining = items.filter(item => !itemIds.includes(item.id))
      return [...remaining, ...toMove]
    })
  }, [updateItems])

  const lowerToBottom = useCallback((sceneId: string, itemIds: string[]) => {
    updateItems(sceneId, items => {
      const toMove = items.filter(item => itemIds.includes(item.id))
      const remaining = items.filter(item => !itemIds.includes(item.id))
      return [...toMove, ...remaining]
    })
  }, [updateItems])

  return {
    // State
    scenes,
    selectedSceneId,
    selectedItemIds,
    currentScene,

    // History
    undo,
    redo,
    canUndo,
    canRedo,

    // Scene management
    setSelectedSceneId,
    updateScenes,
    addScene,
    deleteScene,
    duplicateScene,

    // Item management
    updateItems,
    addItem,
    deleteItems,
    duplicateItems,

    // Selection
    selectItems,
    toggleItemSelection,
    selectAllItems,

    // Transforms
    setItemVisibility,
    setItemLock,

    // Alignment
    alignItems,

    // Distribution
    distributeItems,

    // Grouping
    groupItems,
    ungroupItems,

    // Reordering
    raiseItem,
    lowerItem,
    raiseToTop,
    lowerToBottom,
  }
}
