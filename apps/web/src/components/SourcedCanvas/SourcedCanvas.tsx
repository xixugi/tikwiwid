import { useRef, useState, useMemo } from 'react';
import { useWorkspaceStore } from '../../stores/workspaceStore';
import { useSourceIntegration } from '../../hooks/useSourceIntegration';
import { getWidgetPreview } from '../../hooks/useWidgetRenderer';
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
        {itemsWithSources.map(({ item, source }) => {
          if (!source) return null;

          const isSelected = selectedItemIds.includes(item.id);
          const isHovered = hoveredItemId === item.id;

          // Render based on source kind
          let content: React.ReactNode = null;

          switch (source.kind) {
            case 'text':
              const textConfig = source.config as any;
              content = (
                <div
                  style={{
                    fontSize: textConfig.fontSize,
                    color: textConfig.fontColor,
                    fontFamily: textConfig.fontFamily || 'Arial',
                    width: '100%',
                    height: '100%',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    textAlign: 'center',
                    wordWrap: 'break-word',
                  }}
                >
                  {textConfig.content}
                </div>
              );
              break;

            case 'image':
              const imageConfig = source.config as any;
              content = (
                <img
                  src={imageConfig.filePath}
                  alt={source.name}
                  style={{
                    width: '100%',
                    height: '100%',
                    objectFit: 'cover',
                  }}
                />
              );
              break;

            case 'video':
              const videoConfig = source.config as any;
              content = (
                <video
                  src={videoConfig.filePath}
                  style={{
                    width: '100%',
                    height: '100%',
                    objectFit: 'cover',
                  }}
                  loop={videoConfig.loop}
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
                  Camera: {(source.config as any).deviceId}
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
              const colorConfig = source.config as any;
              content = (
                <div
                  style={{
                    width: '100%',
                    height: '100%',
                    backgroundColor: colorConfig.color,
                  }}
                />
              );
              break;

            case 'shape':
              const shapeConfig = source.config as any;
              content = (
                <div
                  style={{
                    width: '100%',
                    height: '100%',
                    backgroundColor: shapeConfig.fillColor,
                    borderRadius: shapeConfig.shapeType === 'circle' ? '50%' : '0',
                  }}
                />
              );
              break;

            case 'widget':
              content = getWidgetPreview((source.config as any).widgetKind, {});
              break;

            case 'browser':
              const browserConfig = source.config as any;
              content = (
                <iframe
                  src={browserConfig.url}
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
                  {source.kind}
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
                transform: `rotate(${item.rotation}deg)`,
                opacity: item.opacity,
                visibility: item.visible ? 'visible' : 'hidden',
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
        })}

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
