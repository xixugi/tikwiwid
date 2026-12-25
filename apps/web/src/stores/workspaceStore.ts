import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { Scene, SceneItem, SourceDefinition } from '@tikwiwid/shared';

export interface SourceConfig {
  type: 'camera' | 'screen' | 'video' | 'image' | 'text' | 'widget' | 'browser' | 'audio' | 'color' | 'shape';
  [key: string]: unknown;
}

export interface WorkspaceItem {
  id: string;
  sourceId: string;
  sceneId: string;
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
  opacity: number;
  visible: boolean;
  locked: boolean;
  layerIndex: number;
  config?: unknown;
}

export interface WorkspaceScene {
  id: string;
  name: string;
  resolution: '1920x1080' | '1080x1920' | '1280x720' | 'custom';
  customResolution?: { width: number; height: number };
  backgroundColor: string;
  items: WorkspaceItem[];
}

export interface WorkspaceSource {
  id: string;
  name: string;
  kind: SourceConfig['type'];
  enabled: boolean;
  config: SourceConfig;
  createdAt: number;
}

export interface WorkspaceWidget {
  id: string;
  kind: 'alert' | 'chat' | 'donation-goal' | 'follower-goal' | 'event-list' | 'media-share' | 'viewer-count' | 'custom';
  name: string;
  config: Record<string, unknown>;
  enabled: boolean;
}

interface WorkspaceState {
  // Scene management
  scenes: WorkspaceScene[];
  activeSceneId: string;
  
  // Source definitions (reusable)
  sources: WorkspaceSource[];
  
  // Widget instances
  widgets: WorkspaceWidget[];
  
  // Selection state
  selectedItemIds: string[];
  selectedSourceId?: string;
  
  // UI State
  ui: {
    leftDockCollapsed: boolean;
    rightDockCollapsed: boolean;
    rightPanelTab: 'properties' | 'chat' | 'activity';
  };

  // ============ Scene Actions ============
  createScene: (name: string, resolution: WorkspaceScene['resolution']) => void;
  updateScene: (sceneId: string, updates: Partial<WorkspaceScene>) => void;
  deleteScene: (sceneId: string) => void;
  setActiveScene: (sceneId: string) => void;
  renameScene: (sceneId: string, newName: string) => void;
  duplicateScene: (sceneId: string) => void;

  // ============ Source Actions ============
  createSource: (name: string, kind: SourceConfig['type'], config: SourceConfig) => string;
  updateSource: (sourceId: string, updates: Partial<WorkspaceSource>) => void;
  deleteSource: (sourceId: string) => void;
  listSources: () => WorkspaceSource[];

  // ============ Scene Item Actions ============
  addItemToScene: (sceneId: string, sourceId: string, initialTransform?: Partial<WorkspaceItem>) => string;
  removeItemFromScene: (sceneId: string, itemId: string) => void;
  updateItem: (sceneId: string, itemId: string, updates: Partial<WorkspaceItem>) => void;
  reorderItems: (sceneId: string, itemIds: string[]) => void;
  
  // ============ Selection Actions ============
  selectItems: (itemIds: string[], multiSelect?: boolean) => void;
  deselectAll: () => void;

  // ============ Widget Actions ============
  createWidget: (kind: WorkspaceWidget['kind'], name: string, config?: Record<string, unknown>) => string;
  updateWidget: (widgetId: string, updates: Partial<WorkspaceWidget>) => void;
  deleteWidget: (widgetId: string) => void;
  
  // ============ UI Actions ============
  toggleLeftDock: () => void;
  toggleRightDock: () => void;
  setRightPanelTab: (tab: WorkspaceState['ui']['rightPanelTab']) => void;

  // ============ Persistence ============
  loadFromBackend: (data: Partial<WorkspaceState>) => void;
  reset: () => void;
}

const DEFAULT_STATE = {
  scenes: [
    {
      id: 'default-scene',
      name: 'Scene 1',
      resolution: '1920x1080' as const,
      backgroundColor: '#000000',
      items: [],
    },
  ],
  activeSceneId: 'default-scene',
  sources: [],
  widgets: [],
  selectedItemIds: [],
  selectedSourceId: undefined,
  ui: {
    leftDockCollapsed: false,
    rightDockCollapsed: false,
    rightPanelTab: 'properties' as const,
  },
};

export const useWorkspaceStore = create<WorkspaceState>()(
  persist(
    (set, get) => ({
      ...DEFAULT_STATE,

      // ============ Scene Management ============
      createScene: (name: string, resolution: WorkspaceScene['resolution']) => {
        const newScene: WorkspaceScene = {
          id: crypto.randomUUID(),
          name,
          resolution,
          backgroundColor: '#000000',
          items: [],
        };

        set((state) => ({
          scenes: [...state.scenes, newScene],
        }));
      },

      updateScene: (sceneId: string, updates: Partial<WorkspaceScene>) => {
        set((state) => ({
          scenes: state.scenes.map((s) =>
            s.id === sceneId ? { ...s, ...updates } : s
          ),
        }));
      },

      deleteScene: (sceneId: string) => {
        set((state) => {
          const newScenes = state.scenes.filter((s) => s.id !== sceneId);
          const newActiveId =
            state.activeSceneId === sceneId
              ? newScenes[0]?.id || DEFAULT_STATE.scenes[0].id
              : state.activeSceneId;

          return {
            scenes: newScenes.length > 0 ? newScenes : DEFAULT_STATE.scenes,
            activeSceneId: newActiveId,
          };
        });
      },

      setActiveScene: (sceneId: string) => {
        set({ activeSceneId: sceneId, selectedItemIds: [] });
      },

      renameScene: (sceneId: string, newName: string) => {
        get().updateScene(sceneId, { name: newName });
      },

      duplicateScene: (sceneId: string) => {
        const scene = get().scenes.find((s) => s.id === sceneId);
        if (!scene) return;

        const newScene: WorkspaceScene = {
          ...scene,
          id: crypto.randomUUID(),
          name: `${scene.name} (Copy)`,
          items: scene.items.map((item) => ({
            ...item,
            id: crypto.randomUUID(),
          })),
        };

        set((state) => ({
          scenes: [...state.scenes, newScene],
        }));
      },

      // ============ Source Management ============
      createSource: (name: string, kind: SourceConfig['type'], config: SourceConfig): string => {
        const id = crypto.randomUUID();
        const newSource: WorkspaceSource = {
          id,
          name,
          kind,
          enabled: true,
          config,
          createdAt: Date.now(),
        };

        set((state) => ({
          sources: [...state.sources, newSource],
        }));

        return id;
      },

      updateSource: (sourceId: string, updates: Partial<WorkspaceSource>) => {
        set((state) => ({
          sources: state.sources.map((s) =>
            s.id === sourceId ? { ...s, ...updates } : s
          ),
        }));
      },

      deleteSource: (sourceId: string) => {
        set((state) => ({
          sources: state.sources.filter((s) => s.id !== sourceId),
          scenes: state.scenes.map((scene) => ({
            ...scene,
            items: scene.items.filter((item) => item.sourceId !== sourceId),
          })),
        }));
      },

      listSources: () => {
        return get().sources;
      },

      // ============ Scene Item Management ============
      addItemToScene: (
        sceneId: string,
        sourceId: string,
        initialTransform?: Partial<WorkspaceItem>
      ): string => {
        const itemId = crypto.randomUUID();
        const scene = get().scenes.find((s) => s.id === sceneId);
        if (!scene) return itemId;

        const newItem: WorkspaceItem = {
          id: itemId,
          sourceId,
          sceneId,
          x: initialTransform?.x ?? 100,
          y: initialTransform?.y ?? 100,
          width: initialTransform?.width ?? 320,
          height: initialTransform?.height ?? 180,
          rotation: initialTransform?.rotation ?? 0,
          opacity: initialTransform?.opacity ?? 1,
          visible: initialTransform?.visible ?? true,
          locked: initialTransform?.locked ?? false,
          layerIndex: scene.items.length,
          config: initialTransform?.config,
        };

        get().updateScene(sceneId, {
          items: [...scene.items, newItem],
        });

        return itemId;
      },

      removeItemFromScene: (sceneId: string, itemId: string) => {
        const scene = get().scenes.find((s) => s.id === sceneId);
        if (!scene) return;

        get().updateScene(sceneId, {
          items: scene.items.filter((item) => item.id !== itemId),
        });
      },

      updateItem: (sceneId: string, itemId: string, updates: Partial<WorkspaceItem>) => {
        const scene = get().scenes.find((s) => s.id === sceneId);
        if (!scene) return;

        get().updateScene(sceneId, {
          items: scene.items.map((item) =>
            item.id === itemId ? { ...item, ...updates } : item
          ),
        });
      },

      reorderItems: (sceneId: string, itemIds: string[]) => {
        const scene = get().scenes.find((s) => s.id === sceneId);
        if (!scene) return;

        const itemsMap = new Map(scene.items.map((item) => [item.id, item]));
        const reorderedItems = itemIds
          .map((id) => itemsMap.get(id))
          .filter((item): item is WorkspaceItem => item !== undefined)
          .map((item, index) => ({ ...item, layerIndex: index }));

        get().updateScene(sceneId, {
          items: reorderedItems,
        });
      },

      // ============ Selection ============
      selectItems: (itemIds: string[], multiSelect = false) => {
        set((state) => ({
          selectedItemIds: multiSelect
            ? Array.from(new Set([...state.selectedItemIds, ...itemIds]))
            : itemIds,
        }));
      },

      deselectAll: () => {
        set({ selectedItemIds: [], selectedSourceId: undefined });
      },

      // ============ Widget Management ============
      createWidget: (kind: WorkspaceWidget['kind'], name: string, config?: Record<string, unknown>): string => {
        const id = crypto.randomUUID();
        const newWidget: WorkspaceWidget = {
          id,
          kind,
          name,
          config: config ?? {},
          enabled: true,
        };

        set((state) => ({
          widgets: [...state.widgets, newWidget],
        }));

        return id;
      },

      updateWidget: (widgetId: string, updates: Partial<WorkspaceWidget>) => {
        set((state) => ({
          widgets: state.widgets.map((w) =>
            w.id === widgetId ? { ...w, ...updates } : w
          ),
        }));
      },

      deleteWidget: (widgetId: string) => {
        set((state) => ({
          widgets: state.widgets.filter((w) => w.id !== widgetId),
        }));
      },

      // ============ UI ============
      toggleLeftDock: () => {
        set((state) => ({
          ui: { ...state.ui, leftDockCollapsed: !state.ui.leftDockCollapsed },
        }));
      },

      toggleRightDock: () => {
        set((state) => ({
          ui: { ...state.ui, rightDockCollapsed: !state.ui.rightDockCollapsed },
        }));
      },

      setRightPanelTab: (tab: WorkspaceState['ui']['rightPanelTab']) => {
        set((state) => ({
          ui: { ...state.ui, rightPanelTab: tab },
        }));
      },

      // ============ Persistence ============
      loadFromBackend: (data: Partial<WorkspaceState>) => {
        set((state) => ({
          ...state,
          ...data,
        }));
      },

      reset: () => {
        set(DEFAULT_STATE);
      },
    }),
    {
      name: 'tikwiwid-workspace',
      version: 1,
    }
  )
);
