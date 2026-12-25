import React, { useState } from 'react';
import { Plus, Trash2, Eye, EyeOff, Lock, LockOpen } from 'lucide-react';
import { useWorkspaceStore } from '../../stores/workspaceStore';
import { SourcedCanvas } from '../SourcedCanvas';
import { AddSourceDialog } from '../AddSourceDialog';
import './studio-integrated.css';

/**
 * Fully integrated Studio component
 * - Scene management (left dock)
 * - Canvas with live rendering (center)
 * - Source properties (right dock)
 * - Add source dialog
 */
export function StudioIntegrated() {
  const store = useWorkspaceStore();
  const [isAddSourceOpen, setIsAddSourceOpen] = useState(false);
  const [rightTab, setRightTab] = useState<'sources' | 'properties' | 'chat'>('properties');

  const scene = store.scenes.find((s) => s.id === store.activeSceneId);
  const selectedItem =
    store.selectedItemIds.length > 0
      ? scene?.items.find((i) => i.id === store.selectedItemIds[0])
      : null;

  const selectedSource = selectedItem ? store.sources.find((s) => s.id === selectedItem.sourceId) : null;

  const handleAddSource = (sourceId: string, itemId: string) => {
    // Auto-select the newly added item
    store.selectItems([itemId]);
    setIsAddSourceOpen(false);
  };

  return (
    <div className="studio-integrated">
      {/* Top Bar */}
      <header className="studio-integrated-topbar">
        <div className="topbar-left">
          <div className="topbar-brand">Tikwiwid Studio</div>
          <div className="topbar-divider" />
          <select
            value={store.activeSceneId}
            onChange={(e) => store.setActiveScene(e.target.value)}
            className="scene-selector"
          >
            {store.scenes.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </div>

        <div className="topbar-right">
          <button
            className="topbar-button"
            onClick={() => store.createScene(`Scene ${store.scenes.length + 1}`, '1920x1080')}
            title="New Scene"
          >
            + Scene
          </button>
        </div>
      </header>

      <div className="studio-integrated-layout">
        {/* Left Dock: Scene Tree */}
        <aside className="studio-left-panel">
          <div className="panel-header">
            <h3>Scenes</h3>
          </div>

          <div className="scene-list">
            {store.scenes.map((s) => (
              <div
                key={s.id}
                className={`scene-item ${s.id === store.activeSceneId ? 'active' : ''}`}
                onClick={() => store.setActiveScene(s.id)}
              >
                <span className="scene-name">{s.name}</span>
                <div className="scene-actions">
                  <button
                    className="scene-action-btn"
                    onClick={(e) => {
                      e.stopPropagation();
                      store.duplicateScene(s.id);
                    }}
                    title="Duplicate scene"
                  >
                    📋
                  </button>
                  <button
                    className="scene-action-btn delete"
                    onClick={(e) => {
                      e.stopPropagation();
                      store.deleteScene(s.id);
                    }}
                    title="Delete scene"
                  >
                    🗑️
                  </button>
                </div>
              </div>
            ))}
          </div>

          <div className="panel-divider" />

          <div className="panel-header">
            <h3>Sources in Scene</h3>
          </div>

          <div className="sources-list">
            {scene?.items.map((item) => {
              const source = store.sources.find((s) => s.id === item.sourceId);
              const isSelected = store.selectedItemIds.includes(item.id);

              return (
                <div
                  key={item.id}
                  className={`source-item ${isSelected ? 'selected' : ''}`}
                  onClick={() => store.selectItems([item.id])}
                >
                  <div className="source-name">{source?.name || 'Unknown'}</div>
                  <div className="source-controls">
                    <button
                      className="source-btn"
                      onClick={(e) => {
                        e.stopPropagation();
                        store.updateItem(store.activeSceneId, item.id, {
                          visible: !item.visible,
                        });
                      }}
                      title={item.visible ? 'Hide' : 'Show'}
                    >
                      {item.visible ? (
                        <Eye size={14} />
                      ) : (
                        <EyeOff size={14} />
                      )}
                    </button>
                    <button
                      className="source-btn"
                      onClick={(e) => {
                        e.stopPropagation();
                        store.updateItem(store.activeSceneId, item.id, {
                          locked: !item.locked,
                        });
                      }}
                      title={item.locked ? 'Unlock' : 'Lock'}
                    >
                      {item.locked ? (
                        <Lock size={14} />
                      ) : (
                        <LockOpen size={14} />
                      )}
                    </button>
                    <button
                      className="source-btn delete"
                      onClick={(e) => {
                        e.stopPropagation();
                        store.removeItemFromScene(store.activeSceneId, item.id);
                      }}
                      title="Delete"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          <button
            className="add-source-btn"
            onClick={() => setIsAddSourceOpen(true)}
          >
            <Plus size={16} />
            Add Source
          </button>
        </aside>

        {/* Center: Canvas */}
        <main className="studio-center">
          {scene ? (
            <SourcedCanvas
              sceneId={scene.id}
              zoom={1}
              onItemSelect={(itemId, multiSelect) => {
                store.selectItems([itemId], multiSelect);
              }}
            />
          ) : (
            <div className="no-scene">No scene selected</div>
          )}
        </main>

        {/* Right Dock: Properties */}
        <aside className="studio-right-panel">
          <div className="panel-tabs">
            <button
              className={`panel-tab ${rightTab === 'properties' ? 'active' : ''}`}
              onClick={() => setRightTab('properties')}
            >
              Properties
            </button>
            <button
              className={`panel-tab ${rightTab === 'chat' ? 'active' : ''}`}
              onClick={() => setRightTab('chat')}
            >
              Chat
            </button>
          </div>

          <div className="panel-content">
            {rightTab === 'properties' ? (
              <div className="properties-panel">
                {selectedItem && selectedSource ? (
                  <>
                    <div className="property-group">
                      <h4>Source: {selectedSource.name}</h4>
                      <p style={{ color: '#68686f', fontSize: '12px' }}>
                        Type: {selectedSource.kind}
                      </p>
                    </div>

                    <div className="property-group">
                      <label>Position</label>
                      <div className="property-row">
                        <input
                          type="number"
                          value={selectedItem.x}
                          onChange={(e) =>
                            store.updateItem(store.activeSceneId, selectedItem.id, {
                              x: parseFloat(e.target.value),
                            })
                          }
                          placeholder="X"
                        />
                        <input
                          type="number"
                          value={selectedItem.y}
                          onChange={(e) =>
                            store.updateItem(store.activeSceneId, selectedItem.id, {
                              y: parseFloat(e.target.value),
                            })
                          }
                          placeholder="Y"
                        />
                      </div>
                    </div>

                    <div className="property-group">
                      <label>Size</label>
                      <div className="property-row">
                        <input
                          type="number"
                          value={selectedItem.width}
                          onChange={(e) =>
                            store.updateItem(store.activeSceneId, selectedItem.id, {
                              width: parseFloat(e.target.value),
                            })
                          }
                          placeholder="Width"
                        />
                        <input
                          type="number"
                          value={selectedItem.height}
                          onChange={(e) =>
                            store.updateItem(store.activeSceneId, selectedItem.id, {
                              height: parseFloat(e.target.value),
                            })
                          }
                          placeholder="Height"
                        />
                      </div>
                    </div>

                    <div className="property-group">
                      <label>Rotation</label>
                      <input
                        type="range"
                        min="0"
                        max="360"
                        value={selectedItem.rotation}
                        onChange={(e) =>
                          store.updateItem(store.activeSceneId, selectedItem.id, {
                            rotation: parseFloat(e.target.value),
                          })
                        }
                      />
                      <span>{selectedItem.rotation}°</span>
                    </div>

                    <div className="property-group">
                      <label>Opacity</label>
                      <input
                        type="range"
                        min="0"
                        max="1"
                        step="0.1"
                        value={selectedItem.opacity}
                        onChange={(e) =>
                          store.updateItem(store.activeSceneId, selectedItem.id, {
                            opacity: parseFloat(e.target.value),
                          })
                        }
                      />
                      <span>{Math.round(selectedItem.opacity * 100)}%</span>
                    </div>
                  </>
                ) : (
                  <div className="no-selection">
                    <p>Select an item on the canvas to view properties</p>
                  </div>
                )}
              </div>
            ) : (
              <div className="chat-panel">
                <p>Live chat coming soon...</p>
              </div>
            )}
          </div>
        </aside>
      </div>

      {/* Add Source Dialog */}
      <AddSourceDialog
        sceneId={store.activeSceneId}
        isOpen={isAddSourceOpen}
        onClose={() => setIsAddSourceOpen(false)}
        onSourceAdded={handleAddSource}
      />
    </div>
  );
}
