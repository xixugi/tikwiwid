import { useRef, useState, useMemo } from 'react';
import { useWorkspaceStore } from '../../stores/workspaceStore';
import { useSourceIntegration } from '../../hooks/useSourceIntegration';
import { useWidgetRenderer, getWidgetPreview } from '../../hooks/useWidgetRenderer';
import type { WorkspaceItem } from '../../stores/workspaceStore';
import './sourced-canvas.css';

interface SourcedCanvasProps {
  sceneId: string;
  zoom?: number;
  onItemSelect?: (itemId: string, multiSelect?: boolean) => void;
}

/**
 * Canvas component that integrates workspace store with rendering
 * Automatically renders all items in the scene with their sources
 */
export function SourcedCanvas({
  sceneId,
  zoom = 1,
  onItemSelect,
}: SourcedCanvasProps) {
  const store = useWorkspaceStore();
  const { getItemsWithSources } = useSourceIntegration(sceneId);
  const canvasRef = useRef<HTMLDivElement>(null);
  const [hoveredItemId, setHoveredItemId] = useState<string | null>(null);

  // Get current scene
  const scene = store.scenes.find((s) => s.id === sceneId);
  const selectedItemIds = store.selectedItemIds;

  // Get all items with their sources
  const itemsWithSources = getItemsWithSources();

  // Calculate canvas dimensions based on resolution
  const canvasDimensions = useMemo(() => {
    if (!scene) return { width: 1920, height: 1080 };

    if (scene.resolution === 'custom' && scene.customResolution) {
      return {
        width: scene.customResolution.width,
        height: scene.customResolution.height,
      };
    }

    const resolutions = {
      '1920x1080': { width: 1920, height: 1080 },
      '1080x1920': { width: 1080, height: 1920 },
      '1280x720': { width: 1280, height: 720 },
    };

    return resolutions[scene.resolution as '1920x1080' | '1080x1920' | '1280x720'] || {
      width: 1920,
      height: 1080,
    };
  }, [scene]);

  // Handle item click
  const handleItemClick = (itemId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    onItemSelect?.(itemId, e.ctrlKey || e.metaKey);
  };

  // Handle canvas background click (deselect)
  const handleCanvasClick = () => {
    store.deselectAll();
  };

  // Render item based on source type
  const renderItem = (item: WorkspaceItem, source: any, widget: any) => {
    const { renderer, transformStyle } = useWidgetRenderer(item, source, [
      ...(widget ? [widget] : []),
    ]);

    if (!renderer) return null;

    const isSelected = selectedItemIds.includes(item.id);
    const isHovered = hoveredItemId === item.id;

    let content: React.ReactNode = null;

    switch (renderer.type) {
      case 'text':
        content = (
          <div
            style={{
              fontSize: renderer.fontSize,
              color: renderer.color,
              fontFamily: renderer.fontFamily,
              width: '100%',
              height: '100%',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              textAlign: 'center',
              wordWrap: 'break-word',
            }}
          >
            {renderer.content}
          </div>
        );
        break;

      case 'image':
        content = (
          <img
            src={renderer.src}
            alt="source"
            style={{
              width: '100%',
              height: '100%',
              objectFit: 'cover',
            }}
          />
        );
        break;

      case 'video':
        content = (
          <video
            src={renderer.src}
            style={{
              width: '100%',
              height: '100%',
              objectFit: 'cover',
            }}
            loop={renderer.loop}
            controls
          />
        );
        break;

      case 'camera':
        content = (
          <div
            style={{
              width: '100%',
              height: '100%',
              backgroundColor: '#000',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#a1a1a8',
              fontSize: '12px',
            }}
          >
            Camera: {renderer.mediaStream}
          </div>
        );
        break;

      case 'screen':
        content = (
          <div
            style={{
              width: '100%',
              height: '100%',
              backgroundColor: '#000',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#a1a1a8',
              fontSize: '12px',
            }}
          >
            Screen Capture
          </div>
        );
        break;

      case 'color':
        content = (
          <div
            style={{
              width: '100%',
              height: '100%',
              backgroundColor: renderer.color,
            }}
          />
        );
        break;

      case 'shape':
        content = (
          <div
            style={{
              width: '100%',
              height: '100%',
              backgroundColor: renderer.fillColor,
              borderRadius: renderer.shapeType === 'circle' ? '50%' : '0',
            }}
          />
        );
        break;

      case 'widget':
        content = (
          <div
            style={{
              width: '100%',
              height: '100%',
            }}
          >
            {getWidgetPreview(renderer.widgetKind, renderer.widgetConfig)}
          </div>
        );
        break;

      case 'browser':
        content = (
          <iframe
            src={renderer.url}
            style={{
              width: '100%',
              height: '100%',
              border: 'none',
            }}
          />
        );
        break;

      default:
        content = (
          <div
            style={{
              width: '100%',
              height: '100%',
              backgroundColor: '#1a1a1c',
              border: '1px solid #303034',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#68686f',
              fontSize: '12px',
            }}
          >
            {renderer.type}
          </div>
        );
    }

    return (
      <div
        key={item.id}
        className={`canvas-item ${isSelected ? 'selected' : ''} ${isHovered ? 'hovered' : ''}`}
        style={{
          position: 'absolute',
          left: `${item.x}px`,
          top: `${item.y}px`,
          width: `${item.width}px`,
          height: `${item.height}px`,
          ...transformStyle,
          cursor: 'pointer',
          border: isSelected ? '2px solid #32b89a' : '1px solid transparent',
          borderRadius: '4px',
          overflow: 'hidden',
        }}
        onClick={(e) => handleItemClick(item.id, e)}
        onMouseEnter={() => setHoveredItemId(item.id)}
        onMouseLeave={() => setHoveredItemId(null)}
      >
        {content}

        {/* Selection indicator */}
        {isSelected && (
          <div
            style={{
              position: 'absolute',
              inset: 0,
              border: '2px solid #32b89a',
              borderRadius: '4px',
              pointerEvents: 'none',
            }}
          />
        )}

        {/* Hover indicator */}
        {isHovered && !isSelected && (
          <div
            style={{
              position: 'absolute',
              inset: 0,
              border: '1px solid rgba(50, 184, 154, 0.5)',
              borderRadius: '4px',
              pointerEvents: 'none',
            }}
          />
        )}
      </div>
    );
  };

  if (!scene) {
    return (
      <div className="sourced-canvas-error">
        <p>Scene not found</p>
      </div>
    );
  }

  return (
    <div
      className="sourced-canvas-container"
      ref={canvasRef}
      onClick={handleCanvasClick}
    >
      <div
        className="sourced-canvas"
        style={{
          width: `${canvasDimensions.width}px`,
          height: `${canvasDimensions.height}px`,
          backgroundColor: scene.backgroundColor,
          position: 'relative',
          overflow: 'hidden',
          transform: `scale(${zoom})`,
          transformOrigin: 'top left',
        }}
      >
        {itemsWithSources.map(({ item, source }: { item: WorkspaceItem; source: any }) =>
          renderItem(item, source, store.widgets.find((w) => w.id === item.id))
        )}

        {/* Empty state */}
        {itemsWithSources.length === 0 && (
          <div
            style={{
              position: 'absolute',
              inset: 0,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#68686f',
              fontSize: '14px',
            }}
          >
            No items on canvas. Add a source to get started.
          </div>
        )}
      </div>
    </div>
  );
}
