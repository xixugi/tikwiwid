import { useState } from 'react';
import { useWorkspaceStore } from '../stores/workspaceStore';
import type { WorkspaceScene, WorkspaceItem, WorkspaceSource } from '../stores/workspaceStore';

/**
 * Hook to integrate source creation with canvas rendering
 * Handles: Creating sources → Adding to scene → Rendering on canvas
 */
export function useSourceIntegration(sceneId: string) {
  const store = useWorkspaceStore();
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Get current scene
  const scene = store.scenes.find((s) => s.id === sceneId);

  // Get items for this scene
  const sceneItems = scene?.items || [];

  // Get all sources
  const sources = store.sources;

  /**
   * Create a new source from template and add to scene
   */
  const addSourceToScene = useCallback(
    async (
      sourceName: string,
      sourceKind: WorkspaceSource['kind'],
      config: Record<string, unknown>,
      position?: { x: number; y: number }
    ) => {
      setIsLoading(true);
      setError(null);

      try {
        // Create source definition
        const sourceId = store.createSource(sourceName, sourceKind, {
          type: sourceKind,
          ...config,
        });

        // Add to scene at specified position or default
        const itemId = store.addItemToScene(sceneId, sourceId, {
          x: position?.x ?? 100,
          y: position?.y ?? 100,
          width: 320,
          height: 180,
        });

        // Optionally sync to backend
        await syncSourceToBackend(sourceId, sceneId, itemId);

        return { sourceId, itemId };
      } catch (err) {
        const errorMessage = err instanceof Error ? err.message : 'Unknown error';
        setError(errorMessage);
        throw err;
      } finally {
        setIsLoading(false);
      }
    },
    [store, sceneId]
  );

  /**
   * Update an existing item on the canvas
   */
  const updateSceneItem = useCallback(
    (itemId: string, updates: Partial<WorkspaceItem>) => {
      store.updateItem(sceneId, itemId, updates);
    },
    [store, sceneId]
  );

  /**
   * Remove item from scene
   */
  const removeSceneItem = useCallback(
    (itemId: string) => {
      store.removeItemFromScene(sceneId, itemId);
    },
    [store, sceneId]
  );

  /**
   * Get item by ID
   */
  const getSceneItem = useCallback(
    (itemId: string) => {
      return sceneItems.find((item) => item.id === itemId);
    },
    [sceneItems]
  );

  /**
   * Get source by ID
   */
  const getSource = useCallback(
    (sourceId: string) => {
      return sources.find((source) => source.id === sourceId);
    },
    [sources]
  );

  /**
   * Get item with resolved source info
   */
  const getItemWithSource = useCallback(
    (itemId: string) => {
      const item = getSceneItem(itemId);
      if (!item) return null;

      const source = getSource(item.sourceId);
      return { item, source };
    },
    [getSceneItem, getSource]
  );

  /**
   * List all items with their sources
   */
  const getItemsWithSources = useCallback(() => {
    return sceneItems
      .map((item) => {
        const source = getSource(item.sourceId);
        return { item, source };
      })
      .filter(({ source }) => source !== undefined);
  }, [sceneItems, getSource]);

  return {
    // State
    scene,
    sceneItems,
    sources,
    isLoading,
    error,

    // Actions
    addSourceToScene,
    updateSceneItem,
    removeSceneItem,

    // Queries
    getSceneItem,
    getSource,
    getItemWithSource,
    getItemsWithSources,
  };
}

/**
 * Sync source to backend
 * This can be extended to persist to database
 */
async function syncSourceToBackend(
  sourceId: string,
  sceneId: string,
  itemId: string
) {
  try {
    // TODO: Implement backend sync when API is ready
    // await fetch('/api/sources', { method: 'POST', body: JSON.stringify(...) })
    // await fetch(`/api/scenes/${sceneId}/items`, { method: 'POST', body: JSON.stringify(...) })

    console.log('Source synced:', { sourceId, sceneId, itemId });
  } catch (error) {
    console.error('Failed to sync source to backend:', error);
    // Don't throw - allow local operation even if sync fails
  }
}
