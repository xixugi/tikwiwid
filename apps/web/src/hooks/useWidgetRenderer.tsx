import { useMemo } from 'react';
import type { WorkspaceItem, WorkspaceSource, WorkspaceWidget } from '../stores/workspaceStore';

/**
 * Hook to render widgets and media on canvas
 * Handles: Type-specific rendering, media streams, widget config
 */
export function useWidgetRenderer(
  item: WorkspaceItem | undefined,
  source: WorkspaceSource | undefined,
  widgets: WorkspaceWidget[]
) {
  /**
   * Get render context for item
   */
  const renderContext = useMemo(() => {
    if (!item || !source) return null;

    const widget = widgets.find((w) => w.id === source.id);

    return {
      item,
      source,
      widget,
      type: source.kind,
      config: source.config,
      widgetConfig: widget?.config,
    };
  }, [item, source, widgets]);

  /**
   * Render different source types
   */
  const renderer = useMemo(() => {
    if (!renderContext) return null;

    const { type, config, widgetConfig } = renderContext;

    switch (type) {
      case 'camera':
        return {
          type: 'camera',
          mediaStream: (config as any).deviceId,
          frameRate: (config as any).frameRate,
        };

      case 'screen':
        return {
          type: 'screen',
          includeAudio: (config as any).includeAudio,
        };

      case 'video':
        return {
          type: 'video',
          src: (config as any).filePath,
          volume: (config as any).volume,
          loop: (config as any).loop,
        };

      case 'image':
        return {
          type: 'image',
          src: (config as any).filePath,
        };

      case 'text':
        return {
          type: 'text',
          content: (config as any).content,
          fontSize: (config as any).fontSize,
          color: (config as any).fontColor,
          fontFamily: (config as any).fontFamily || 'Arial',
        };

      case 'audio':
        return {
          type: 'audio',
          deviceId: (config as any).deviceId,
        };

      case 'browser':
        return {
          type: 'browser',
          url: (config as any).url,
          customCss: (config as any).customCss,
        };

      case 'color':
        return {
          type: 'color',
          color: (config as any).color,
        };

      case 'shape':
        return {
          type: 'shape',
          shapeType: (config as any).shapeType,
          fillColor: (config as any).fillColor,
        };

      case 'widget':
        return {
          type: 'widget',
          widgetKind: (config as any).widgetKind,
          widgetConfig,
        };

      default:
        return { type: 'unknown' };
    }
  }, [renderContext]);

  /**
   * Get CSS transform style
   */
  const transformStyle = useMemo(() => {
    if (!item) return {};

    return {
      transform: `translate(${item.x}px, ${item.y}px) rotate(${item.rotation}deg)`,
      opacity: item.opacity,
      visibility: item.visible ? 'visible' : 'hidden',
    } as React.CSSProperties;
  }, [item]);

  /**
   * Get dimensions
   */
  const dimensions = useMemo(() => {
    if (!item) return { width: 0, height: 0 };

    return {
      width: item.width,
      height: item.height,
    };
  }, [item]);

  return {
    renderContext,
    renderer,
    transformStyle,
    dimensions,
  };
}

/**
 * Widget preview renderer component
 * Shows what the widget will look like
 */
export function getWidgetPreview(
  widgetKind: string,
  config: Record<string, unknown> | undefined
) {
  const accent = (config?.accent as string) || '#32b89a';

  switch (widgetKind) {
    case 'chat':
      return (
        <div
          style={{
            backgroundColor: '#1a1a1c',
            border: `1px solid ${accent}`,
            borderRadius: '4px',
            padding: '12px',
            color: '#f1f1f3',
            fontSize: '12px',
          }}
        >
          <div style={{ fontWeight: 600, marginBottom: '8px' }}>Chat Box</div>
          <div style={{ color: '#a1a1a8' }}>Live chat messages here</div>
        </div>
      );

    case 'alert':
      return (
        <div
          style={{
            backgroundColor: accent,
            borderRadius: '4px',
            padding: '16px',
            color: '#101011',
            fontSize: '14px',
            fontWeight: 600,
            textAlign: 'center',
          }}
        >
          Alert Notification
        </div>
      );

    case 'donation-goal':
    case 'follower-goal':
    case 'subscriber-goal':
      const label =
        widgetKind === 'donation-goal'
          ? 'Donation'
          : widgetKind === 'follower-goal'
            ? 'Follower'
            : 'Subscriber';

      return (
        <div
          style={{
            backgroundColor: '#1a1a1c',
            border: '1px solid #303034',
            borderRadius: '4px',
            padding: '12px',
            color: '#f1f1f3',
            fontSize: '12px',
          }}
        >
          <div style={{ fontWeight: 600, marginBottom: '8px' }}>{label} Goal</div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <div
              style={{
                flex: 1,
                height: '4px',
                backgroundColor: '#303034',
                borderRadius: '2px',
                overflow: 'hidden',
              }}
            >
              <div
                style={{
                  width: '30%',
                  height: '100%',
                  backgroundColor: accent,
                }}
              />
            </div>
            <span style={{ fontSize: '11px', color: '#68686f' }}>30%</span>
          </div>
        </div>
      );

    case 'viewer-count':
      return (
        <div
          style={{
            backgroundColor: '#1a1a1c',
            border: '1px solid #303034',
            borderRadius: '4px',
            padding: '12px',
            color: accent,
            fontSize: '24px',
            fontWeight: 600,
            textAlign: 'center',
          }}
        >
          —
        </div>
      );

    case 'event-list':
      return (
        <div
          style={{
            backgroundColor: '#1a1a1c',
            border: '1px solid #303034',
            borderRadius: '4px',
            padding: '12px',
            color: '#f1f1f3',
            fontSize: '12px',
          }}
        >
          <div style={{ fontWeight: 600, marginBottom: '8px' }}>Recent Activity</div>
          <div style={{ color: '#68686f' }}>Events will appear here</div>
        </div>
      );

    case 'media-share':
      return (
        <div
          style={{
            backgroundColor: '#1a1a1c',
            border: '1px solid #303034',
            borderRadius: '4px',
            padding: '12px',
            color: '#f1f1f3',
            fontSize: '12px',
          }}
        >
          <div style={{ fontWeight: 600, marginBottom: '8px' }}>Media Share</div>
          <div style={{ color: '#68686f' }}>Queue: 0</div>
        </div>
      );

    default:
      return (
        <div
          style={{
            backgroundColor: '#1a1a1c',
            border: '1px solid #303034',
            borderRadius: '4px',
            padding: '12px',
            color: '#a1a1a8',
            fontSize: '12px',
            textAlign: 'center',
          }}
        >
          Widget Preview
        </div>
      );
  }
}
