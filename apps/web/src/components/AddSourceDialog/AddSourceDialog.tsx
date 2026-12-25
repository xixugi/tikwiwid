import React, { useState } from 'react';
import {
  Camera,
  Monitor,
  Image,
  FileVideo,
  Type,
  Box,
  Radio,
  Globe,
  Music,
  AlertCircle,
  CheckCircle2,
  X,
} from 'lucide-react';
import { useWorkspaceStore } from '../../stores/workspaceStore';
import type { SourceConfig } from '../../stores/workspaceStore';
import './add-source-dialog.css';

type SourceCategory = 'capture' | 'media' | 'design' | 'web' | 'widgets' | 'all';
type SourceKind = SourceConfig['type'];

interface SourceTemplate {
  id: string;
  kind: SourceKind;
  name: string;
  description: string;
  category: SourceCategory;
  icon: React.ReactNode;
  defaultConfig: SourceConfig;
  configFields: Array<{
    name: string;
    label: string;
    type: 'text' | 'number' | 'select' | 'checkbox' | 'color';
    options?: Array<{ label: string; value: string }>;
  }>;
}

const SOURCE_TEMPLATES: SourceTemplate[] = [
  // ============ CAPTURE ============
  {
    id: 'camera',
    kind: 'camera',
    name: 'Camera',
    description: 'Real-time camera capture',
    category: 'capture',
    icon: <Camera size={20} />,
    defaultConfig: { type: 'camera' },
    configFields: [
      {
        name: 'deviceId',
        label: 'Camera Device',
        type: 'select',
        options: [], // Populated at runtime
      },
      {
        name: 'frameRate',
        label: 'Frame Rate',
        type: 'select',
        options: [
          { label: '24 fps', value: '24' },
          { label: '30 fps', value: '30' },
          { label: '60 fps', value: '60' },
        ],
      },
    ],
  },
  {
    id: 'screen',
    kind: 'screen',
    name: 'Screen Capture',
    description: 'Capture screen or window',
    category: 'capture',
    icon: <Monitor size={20} />,
    defaultConfig: { type: 'screen' },
    configFields: [
      {
        name: 'includeAudio',
        label: 'Include Audio',
        type: 'checkbox',
      },
    ],
  },

  // ============ MEDIA ============
  {
    id: 'image',
    kind: 'image',
    name: 'Image',
    description: 'Static image file',
    category: 'media',
    icon: <Image size={20} />,
    defaultConfig: { type: 'image' },
    configFields: [
      {
        name: 'filePath',
        label: 'Image File',
        type: 'text',
      },
    ],
  },
  {
    id: 'video',
    kind: 'video',
    name: 'Video',
    description: 'Video file playback',
    category: 'media',
    icon: <FileVideo size={20} />,
    defaultConfig: { type: 'video' },
    configFields: [
      {
        name: 'filePath',
        label: 'Video File',
        type: 'text',
      },
      {
        name: 'volume',
        label: 'Volume',
        type: 'number',
      },
      {
        name: 'loop',
        label: 'Loop',
        type: 'checkbox',
      },
    ],
  },
  {
    id: 'audio',
    kind: 'audio',
    name: 'Audio Input',
    description: 'Audio device or file',
    category: 'media',
    icon: <Music size={20} />,
    defaultConfig: { type: 'audio' },
    configFields: [
      {
        name: 'deviceId',
        label: 'Audio Device',
        type: 'select',
        options: [],
      },
    ],
  },

  // ============ DESIGN ============
  {
    id: 'text',
    kind: 'text',
    name: 'Text',
    description: 'Dynamic text element',
    category: 'design',
    icon: <Type size={20} />,
    defaultConfig: { type: 'text' },
    configFields: [
      {
        name: 'content',
        label: 'Text Content',
        type: 'text',
      },
      {
        name: 'fontSize',
        label: 'Font Size',
        type: 'number',
      },
      {
        name: 'fontColor',
        label: 'Color',
        type: 'color',
      },
    ],
  },
  {
    id: 'shape',
    kind: 'shape',
    name: 'Shape',
    description: 'Rectangle or graphic element',
    category: 'design',
    icon: <Box size={20} />,
    defaultConfig: { type: 'shape' },
    configFields: [
      {
        name: 'shapeType',
        label: 'Shape Type',
        type: 'select',
        options: [
          { label: 'Rectangle', value: 'rectangle' },
          { label: 'Circle', value: 'circle' },
          { label: 'Triangle', value: 'triangle' },
        ],
      },
      {
        name: 'fillColor',
        label: 'Fill Color',
        type: 'color',
      },
    ],
  },
  {
    id: 'color',
    kind: 'color',
    name: 'Color Fill',
    description: 'Solid color background',
    category: 'design',
    icon: <Box size={20} />,
    defaultConfig: { type: 'color' },
    configFields: [
      {
        name: 'color',
        label: 'Color',
        type: 'color',
      },
    ],
  },

  // ============ WEB ============
  {
    id: 'browser',
    kind: 'browser',
    name: 'Browser Source',
    description: 'Web page or HTML content',
    category: 'web',
    icon: <Globe size={20} />,
    defaultConfig: { type: 'browser' },
    configFields: [
      {
        name: 'url',
        label: 'URL',
        type: 'text',
      },
      {
        name: 'customCss',
        label: 'Custom CSS',
        type: 'text',
      },
    ],
  },

  // ============ WIDGETS ============
  {
    id: 'widget-alert',
    kind: 'widget',
    name: 'Alert Box',
    description: 'Notification alerts',
    category: 'widgets',
    icon: <AlertCircle size={20} />,
    defaultConfig: { type: 'widget', widgetKind: 'alert' },
    configFields: [],
  },
  {
    id: 'widget-chat',
    kind: 'widget',
    name: 'Chat Box',
    description: 'Live chat messages',
    category: 'widgets',
    icon: <Radio size={20} />,
    defaultConfig: { type: 'widget', widgetKind: 'chat' },
    configFields: [],
  },
  {
    id: 'widget-donation-goal',
    kind: 'widget',
    name: 'Donation Goal',
    description: 'Donation progress tracker',
    category: 'widgets',
    icon: <Radio size={20} />,
    defaultConfig: { type: 'widget', widgetKind: 'donation-goal' },
    configFields: [],
  },
  {
    id: 'widget-viewer-count',
    kind: 'widget',
    name: 'Viewer Count',
    description: 'Live viewer counter',
    category: 'widgets',
    icon: <Radio size={20} />,
    defaultConfig: { type: 'widget', widgetKind: 'viewer-count' },
    configFields: [],
  },
  {
    id: 'widget-event-list',
    kind: 'widget',
    name: 'Event List',
    description: 'Recent activity feed',
    category: 'widgets',
    icon: <Radio size={20} />,
    defaultConfig: { type: 'widget', widgetKind: 'event-list' },
    configFields: [],
  },
  {
    id: 'widget-media-share',
    kind: 'widget',
    name: 'Media Share',
    description: 'Viewer media requests',
    category: 'widgets',
    icon: <Radio size={20} />,
    defaultConfig: { type: 'widget', widgetKind: 'media-share' },
    configFields: [],
  },
];

interface AddSourceDialogProps {
  sceneId: string;
  isOpen: boolean;
  onClose: () => void;
  onSourceAdded?: (sourceId: string, itemId: string) => void;
}

export function AddSourceDialog({
  sceneId,
  isOpen,
  onClose,
  onSourceAdded,
}: AddSourceDialogProps) {
  const [category, setCategory] = useState<SourceCategory>('all');
  const [selectedTemplate, setSelectedTemplate] = useState<SourceTemplate | null>(null);
  const [config, setConfig] = useState<Record<string, unknown>>({});
  const [step, setStep] = useState<'category' | 'configure'>('category');

  const { createSource, addItemToScene } = useWorkspaceStore();

  const categories = Array.from(
    new Set(SOURCE_TEMPLATES.map((t) => t.category))
  ) as SourceCategory[];

  const filteredTemplates =
    category === 'all'
      ? SOURCE_TEMPLATES
      : SOURCE_TEMPLATES.filter((t) => t.category === category);

  const handleSelectTemplate = (template: SourceTemplate) => {
    setSelectedTemplate(template);
    setConfig(template.defaultConfig);
    setStep('configure');
  };

  const handleCreateSource = async () => {
    if (!selectedTemplate) return;

    try {
      // Create source definition
      const sourceId = createSource(selectedTemplate.name, selectedTemplate.kind, config as SourceConfig);

      // Add to current scene
      const itemId = addItemToScene(sceneId, sourceId, {
        x: 100,
        y: 100,
        width: 320,
        height: 180,
      });

      // Notify parent
      onSourceAdded?.(sourceId, itemId);

      // Close and reset
      onClose();
      setStep('category');
      setSelectedTemplate(null);
      setConfig({});
    } catch (error) {
      console.error('Failed to create source:', error);
    }
  };

  const handleConfigChange = (fieldName: string, value: unknown) => {
    setConfig((prev) => ({
      ...prev,
      [fieldName]: value,
    }));
  };

  if (!isOpen) return null;

  return (
    <div className="add-source-dialog-overlay">
      <div className="add-source-dialog">
        <div className="add-source-header">
          <h2>Add Source</h2>
          <button
            type="button"
            className="add-source-close"
            onClick={onClose}
            aria-label="Close"
          >
            <X size={20} />
          </button>
        </div>

        {step === 'category' ? (
          <>
            <div className="add-source-categories">
              <button
                type="button"
                className={`category-button ${category === 'all' ? 'active' : ''}`}
                onClick={() => setCategory('all')}
              >
                All
              </button>
              {categories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  className={`category-button ${category === cat ? 'active' : ''}`}
                  onClick={() => setCategory(cat)}
                >
                  {cat.charAt(0).toUpperCase() + cat.slice(1)}
                </button>
              ))}
            </div>

            <div className="add-source-templates">
              {filteredTemplates.map((template) => (
                <button
                  key={template.id}
                  type="button"
                  className="source-template"
                  onClick={() => handleSelectTemplate(template)}
                >
                  <div className="source-template-icon">{template.icon}</div>
                  <div className="source-template-info">
                    <h3>{template.name}</h3>
                    <p>{template.description}</p>
                  </div>
                </button>
              ))}
            </div>
          </>
        ) : selectedTemplate ? (
          <>
            <div className="add-source-configure">
              <div className="configure-header">
                <button
                  type="button"
                  className="back-button"
                  onClick={() => setStep('category')}
                >
                  ← Back
                </button>
                <h3>{selectedTemplate.name}</h3>
              </div>

              <div className="configure-fields">
                {selectedTemplate.configFields.length === 0 ? (
                  <p className="no-config">No configuration needed</p>
                ) : (
                  selectedTemplate.configFields.map((field) => (
                    <div key={field.name} className="config-field">
                      <label>{field.label}</label>
                      {field.type === 'text' && (
                        <input
                          type="text"
                          value={(config[field.name] as string) || ''}
                          onChange={(e) =>
                            handleConfigChange(field.name, e.target.value)
                          }
                          placeholder={`Enter ${field.label.toLowerCase()}`}
                        />
                      )}
                      {field.type === 'number' && (
                        <input
                          type="number"
                          value={(config[field.name] as number) || 0}
                          onChange={(e) =>
                            handleConfigChange(field.name, e.target.valueAsNumber)
                          }
                        />
                      )}
                      {field.type === 'checkbox' && (
                        <input
                          type="checkbox"
                          checked={(config[field.name] as boolean) || false}
                          onChange={(e) =>
                            handleConfigChange(field.name, e.target.checked)
                          }
                        />
                      )}
                      {field.type === 'color' && (
                        <input
                          type="color"
                          value={(config[field.name] as string) || '#000000'}
                          onChange={(e) =>
                            handleConfigChange(field.name, e.target.value)
                          }
                        />
                      )}
                      {field.type === 'select' && (
                        <select
                          value={(config[field.name] as string) || ''}
                          onChange={(e) =>
                            handleConfigChange(field.name, e.target.value)
                          }
                        >
                          <option value="">Select {field.label.toLowerCase()}</option>
                          {field.options?.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      )}
                    </div>
                  ))
                )}
              </div>

              <div className="add-source-actions">
                <button
                  type="button"
                  className="add-source-cancel"
                  onClick={() => setStep('category')}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="add-source-create"
                  onClick={handleCreateSource}
                >
                  <CheckCircle2 size={16} />
                  Add to Scene
                </button>
              </div>
            </div>
          </>
        ) : null}
      </div>
    </div>
  );
}
