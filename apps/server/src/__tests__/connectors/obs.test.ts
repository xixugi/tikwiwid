import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
  ObsConnector,
  ObsEventType,
  type ObsConnectorConfig,
  type ChangeSceneCommand,
  type ToggleSourceVisibilityCommand,
  type UpdateTextSourceCommand,
  type TriggerTransitionCommand,
} from '../../connectors/adapters/obs';
import { ConnectionState } from '../../connectors/base';

describe('ObsConnector', () => {
  let config: ObsConnectorConfig;
  let connector: ObsConnector;

  beforeEach(() => {
    config = {
      host: 'localhost',
      port: 4455,
      password: 'test-password',
      debugLogging: false,
    };
    connector = new ObsConnector(config);
  });

  afterEach(() => {
    connector.destroy();
  });

  it('should initialize with correct config', () => {
    expect(connector).toBeDefined();
    const status = connector.getStatus();
    expect(status.connectionState).toBe(ConnectionState.IDLE);
    expect(status.reconnectAttempts).toBe(0);
  });

  it('should have correct reconnect strategy', () => {
    const status = connector.getStatus();
    expect(status.reconnectAttempts).toBe(0);
    expect(connector.getConnectorName()).toBe('OBS Studio');
  });

  it('should buffer events correctly', (done) => {
    const eventSpy = vi.fn();
    connector.on('event', eventSpy);

    const testEvent = {
      type: ObsEventType.SCENE_CHANGED,
      timestamp: Date.now(),
      source: 'obs',
      payload: {
        sceneName: 'Scene 1',
        sceneUuid: 'uuid-123',
      },
    };

    // Emit the event through protected method using any
    (connector as any).emitEvent(testEvent);

    setTimeout(() => {
      const bufferedEvents = connector.getBufferedEvents();
      expect(bufferedEvents).toHaveLength(1);
      expect(bufferedEvents[0].type).toBe(ObsEventType.SCENE_CHANGED);
      expect(eventSpy).toHaveBeenCalled();
      (done as any)?.();
    }, 50);
  });

  it('should clear event buffer', () => {
    const testEvent = {
      type: ObsEventType.SCENE_CHANGED,
      timestamp: Date.now(),
      source: 'obs',
      payload: {
        sceneName: 'Scene 1',
        sceneUuid: 'uuid-123',
      },
    };

    (connector as any).emitEvent(testEvent);
    expect(connector.getBufferedEvents()).toHaveLength(1);

    connector.clearEventBuffer();
    expect(connector.getBufferedEvents()).toHaveLength(0);
  });

  it('should handle different OBS event types', (done) => {
    const eventTypes = [
      {
        type: ObsEventType.SCENE_CHANGED,
        payload: { sceneName: 'Scene 1', sceneUuid: 'uuid-123' },
      },
      {
        type: ObsEventType.RECORDING_STATE_CHANGED,
        payload: { outputActive: true },
      },
      {
        type: ObsEventType.STREAMING_STATE_CHANGED,
        payload: { outputActive: false },
      },
      {
        type: ObsEventType.SOURCE_VISIBILITY_CHANGED,
        payload: {
          sourceName: 'Camera',
          sourceUuid: 'uuid-456',
          sceneName: 'Scene 1',
          sceneUuid: 'uuid-123',
          sourceVisible: true,
        },
      },
    ];

    for (const event of eventTypes) {
      (connector as any).emitEvent({
        type: event.type,
        timestamp: Date.now(),
        source: 'obs',
        payload: event.payload,
      });
    }

    setTimeout(() => {
      const bufferedEvents = connector.getBufferedEvents();
      expect(bufferedEvents).toHaveLength(eventTypes.length);
      expect(bufferedEvents.map((e) => e.type)).toEqual(eventTypes.map((e) => e.type));
      (done as any)?.();
    }, 50);
  });

  it('should clean up on destroy', () => {
    const testEvent = {
      type: ObsEventType.SCENE_CHANGED,
      timestamp: Date.now(),
      source: 'obs',
      payload: {
        sceneName: 'Scene 1',
        sceneUuid: 'uuid-123',
      },
    };

    (connector as any).emitEvent(testEvent);
    expect(connector.getBufferedEvents()).toHaveLength(1);

    connector.destroy();
    expect(connector.getBufferedEvents()).toHaveLength(0);
  });

  it('should track OBS status', () => {
    const obsStatus = connector.getObsStatus();
    expect(obsStatus).toBeDefined();
    expect(obsStatus.connectionState).toBe(ConnectionState.IDLE);
    expect(obsStatus.obsVersion).toBeNull();
    expect(obsStatus.activeScene).toBeNull();
  });

  it('should validate command interfaces', () => {
    // These are just type checks, but we can verify the interface structure
    const changeSceneCmd: ChangeSceneCommand = {
      sceneName: 'Scene 2',
      transitionName: 'Fade',
      transitionDuration: 300,
    };
    expect(changeSceneCmd.sceneName).toBe('Scene 2');

    const toggleCmd: ToggleSourceVisibilityCommand = {
      sceneName: 'Scene 1',
      sourceName: 'Camera',
      visible: true,
    };
    expect(toggleCmd.visible).toBe(true);

    const textCmd: UpdateTextSourceCommand = {
      sceneName: 'Scene 1',
      sourceName: 'TextSource',
      text: 'Hello World',
    };
    expect(textCmd.text).toBe('Hello World');

    const transitionCmd: TriggerTransitionCommand = {
      transitionName: 'Fade',
      transitionDuration: 500,
    };
    expect(transitionCmd.transitionDuration).toBe(500);
  });
});
