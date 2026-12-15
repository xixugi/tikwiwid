import OBSWebSocket from 'obs-websocket-js';
import { BaseConnector, ConnectionState, type ConnectorConfig, type ConnectorEvent } from '../base';
import { getLogger } from '../../lib/logger';

/**
 * Type stubs for obs-websocket-js v5 API calls that lack proper TypeScript definitions.
 * These ensure type safety when calling OBS RPC methods with specific parameter contracts.
 */
interface ObsRpcRequest<T = Record<string, unknown>> {
  __request: T;
}

interface SetCurrentSceneTransitionRequest {
  transitionName?: string;
  transitionDuration?: number;
}

interface SetSceneItemEnableStateRequest {
  sceneName: string;
  sceneItemId: number;
  sceneItemEnabled: boolean;
}

interface GetSceneItemListRequest {
  sceneName: string;
}

interface SetSourceSettingsRequest {
  sourceName: string;
  sourceSettings: Record<string, unknown>;
}

interface TriggerStudioModeTransitionRequest {
  // No parameters required
}

/**
 * OBS Studio specific event types
 */
export enum ObsEventType {
  SCENE_CHANGED = 'obs:scene_changed',
  SOURCE_VISIBILITY_CHANGED = 'obs:source_visibility_changed',
  RECORDING_STATE_CHANGED = 'obs:recording_state_changed',
  STREAMING_STATE_CHANGED = 'obs:streaming_state_changed',
  CONNECTION_STATE = 'obs:connection_state',
  SCENE_ITEM_TRANSFORM_CHANGED = 'obs:scene_item_transform_changed',
  SOURCE_FILTER_ENABLED_CHANGED = 'obs:source_filter_enabled_changed',
}

/**
 * OBS configuration interface
 */
export interface ObsConnectorConfig extends ConnectorConfig {
  host: string;
  port: number;
  password?: string;
}

/**
 * Scene changed event payload
 */
export interface SceneChangedPayload {
  sceneName: string;
  sceneUuid: string;
  transitionDuration?: number;
}

/**
 * Source visibility changed payload
 */
export interface SourceVisibilityChangedPayload {
  sourceName: string;
  sourceUuid: string;
  sceneName: string;
  sceneUuid: string;
  sourceVisible: boolean;
}

/**
 * Recording state changed payload
 */
export interface RecordingStateChangedPayload {
  outputActive: boolean;
  outputPath?: string;
  outputFormat?: string;
}

/**
 * Streaming state changed payload
 */
export interface StreamingStateChangedPayload {
  outputActive: boolean;
  outputUrl?: string;
  outputKey?: string;
}

/**
 * Text source update command
 */
export interface UpdateTextSourceCommand {
  sceneName: string;
  sourceName: string;
  text: string;
}

/**
 * Change scene command
 */
export interface ChangeSceneCommand {
  sceneName: string;
  transitionName?: string;
  transitionDuration?: number;
}

/**
 * Toggle source visibility command
 */
export interface ToggleSourceVisibilityCommand {
  sceneName: string;
  sourceName: string;
  visible?: boolean;
}

/**
 * Trigger transition command
 */
export interface TriggerTransitionCommand {
  transitionName?: string;
  transitionDuration?: number;
}

/**
 * OBS Studio WebSocket Connector
 * Connects to OBS Studio via obs-websocket-js v5 and normalizes events
 */
export class ObsConnector extends BaseConnector<ObsConnectorConfig, ConnectorEvent> {
  private obs: OBSWebSocket | null = null;
  private connectionStartTime: number = 0;
  private obsVersion: string | null = null;
  private activeScene: string | null = null;

  constructor(config: ObsConnectorConfig) {
    super({
      enableAutoReconnect: true,
      reconnectStrategy: {
        initialDelayMs: 2000,
        maxDelayMs: 30000,
        backoffMultiplier: 2,
        maxAttempts: 10,
      },
      eventBufferSize: 100,
      debugLogging: config.debugLogging ?? false,
      ...config,
    });
  }

  /**
   * Connect to OBS Studio
   */
  async connect(): Promise<void> {
    const logger = getLogger();

    try {
      this.setConnectionState(ConnectionState.CONNECTING);
      logger.info('OBS Studio connector: attempting connection', {
        host: this.config.host,
        port: this.config.port,
        connector: 'obs',
      });

      this.obs = new OBSWebSocket();

      this.setupEventListeners();

      // Connect to OBS
      await this.obs.connect(`ws://${this.config.host}:${this.config.port}`, this.config.password);

      // Get version and other info
      const versionInfo = await this.obs.call('GetVersion');
      this.obsVersion = versionInfo.obsVersion;

      // Get active scene
      const sceneInfo = await this.obs.call('GetCurrentProgramScene');
      this.activeScene = sceneInfo.currentProgramSceneName;

      this.connectionStartTime = Date.now();
      this.setConnectionState(ConnectionState.CONNECTED);
      logger.info('OBS Studio connector: connected successfully', {
        host: this.config.host,
        port: this.config.port,
        obsVersion: this.obsVersion,
        activeScene: this.activeScene,
        connector: 'obs',
      });

      // Emit connection state event
      this.emitEvent({
        type: ObsEventType.CONNECTION_STATE,
        timestamp: Date.now(),
        source: 'obs',
        payload: {
          state: ConnectionState.CONNECTED,
          obsVersion: this.obsVersion,
          activeScene: this.activeScene,
          timestamp: this.connectionStartTime,
        },
      });
    } catch (error) {
      logger.error(
        'OBS Studio connector: connection failed',
        error instanceof Error ? error : new Error(String(error)),
        {
          host: this.config.host,
          port: this.config.port,
          connector: 'obs',
        }
      );

      this.setError(error instanceof Error ? error : new Error(String(error)));
      await this.scheduleReconnect();
    }
  }

  /**
   * Disconnect from OBS Studio
   */
  async disconnect(): Promise<void> {
    // Get logger if available
    let logger: ReturnType<typeof getLogger> | null = null;
    let loggerError: Error | null = null;

    try {
      logger = getLogger();
    } catch (error) {
      loggerError = error instanceof Error ? error : new Error(String(error));
    }

    try {
      this.setConnectionState(ConnectionState.DISCONNECTING);
      this.clearReconnectTimer();

      if (this.obs) {
        await this.obs.disconnect();
        this.obs = null;
      }

      this.setConnectionState(ConnectionState.DISCONNECTED);

      if (logger) {
        logger.info('OBS Studio connector: disconnected successfully', {
          host: this.config.host,
          port: this.config.port,
          connector: 'obs',
        });
      }

      // Emit disconnection event
      this.emitEvent({
        type: ObsEventType.CONNECTION_STATE,
        timestamp: Date.now(),
        source: 'obs',
        payload: {
          state: ConnectionState.DISCONNECTED,
          uptime: this.connectionStartTime ? Date.now() - this.connectionStartTime : 0,
        },
      });
    } catch (error) {
      if (logger) {
        logger.error(
          'OBS Studio connector: disconnection error',
          error instanceof Error ? error : new Error(String(error)),
          {
            host: this.config.host,
            port: this.config.port,
            connector: 'obs',
          }
        );
      } else if (loggerError) {
        console.error(
          'OBS Studio connector: disconnection error (logger unavailable)',
          error
        );
      }

      this.setError(error instanceof Error ? error : new Error(String(error)));
    }
  }

  /**
   * Setup event listeners on OBS connection
   */
  private setupEventListeners(): void {
    if (!this.obs) {
      return;
    }

    const logger = getLogger();

    // Helper to wrap event handlers with error catching.
    // Separates network errors (ConnectionError, ConnectionClosed) from handler errors.
    // Handler errors are logged but do NOT trigger reconnection.
    const createEventHandler = (
      eventName: string,
      handler: (data: any) => void
    ) => {
      return (data: any) => {
        try {
          handler(data);
        } catch (error) {
          const err = error instanceof Error ? error : new Error(String(error));
          logger.error(`OBS: error processing ${eventName} event`, err, {
            connector: 'obs',
            eventName,
          });
          // Log handler errors but do not escalate to reconnection.
          // These are application bugs, not network issues.
        }
      };
    };

    // Scene changed event
    this.obs.on('CurrentProgramSceneChanged', createEventHandler('CurrentProgramSceneChanged', (data: any) => {
      this.activeScene = data.sceneName;
      
      const payload: SceneChangedPayload = {
        sceneName: data.sceneName,
        sceneUuid: data.sceneUuid || '',
      };

      this.emitEvent({
        type: ObsEventType.SCENE_CHANGED,
        timestamp: Date.now(),
        source: 'obs',
        payload,
      });

      logger.debug('OBS scene changed', {
        sceneName: payload.sceneName,
        sceneUuid: payload.sceneUuid,
        connector: 'obs',
      });
    }));

    // Source visibility changed
    this.obs.on('SceneItemEnableStateChanged', createEventHandler('SceneItemEnableStateChanged', (data: any) => {
      const payload: SourceVisibilityChangedPayload = {
        sourceName: data.sourceName,
        sourceUuid: data.sourceUuid || '',
        sceneName: data.sceneName,
        sceneUuid: data.sceneUuid || '',
        sourceVisible: data.sceneItemEnabled,
      };

      this.emitEvent({
        type: ObsEventType.SOURCE_VISIBILITY_CHANGED,
        timestamp: Date.now(),
        source: 'obs',
        payload,
      });

      logger.debug('OBS source visibility changed', {
        sourceName: payload.sourceName,
        sceneName: payload.sceneName,
        sourceVisible: payload.sourceVisible,
        connector: 'obs',
      });
    }));

    // Source active changed (video/audio active state) - check if this event exists
    // Note: This event may not be available in obs-websocket-js v5
    // Commenting out for now, can be re-enabled if library supports it

    // Recording state changed
    this.obs.on('RecordStateChanged', createEventHandler('RecordStateChanged', (data: any) => {
      const payload: RecordingStateChangedPayload = {
        outputActive: data.outputActive,
        outputPath: data.outputPath,
      };

      this.emitEvent({
        type: ObsEventType.RECORDING_STATE_CHANGED,
        timestamp: Date.now(),
        source: 'obs',
        payload,
      });

      logger.debug('OBS recording state changed', {
        outputActive: payload.outputActive,
        connector: 'obs',
      });
    }));

    // Streaming state changed
    this.obs.on('StreamStateChanged', createEventHandler('StreamStateChanged', (data: any) => {
      const payload: StreamingStateChangedPayload = {
        outputActive: data.outputActive,
      };

      this.emitEvent({
        type: ObsEventType.STREAMING_STATE_CHANGED,
        timestamp: Date.now(),
        source: 'obs',
        payload,
      });

      logger.debug('OBS streaming state changed', {
        outputActive: payload.outputActive,
        connector: 'obs',
      });
    }));

    // Scene item transform changed (for transitions/animations)
    this.obs.on('SceneItemTransformChanged', createEventHandler('SceneItemTransformChanged', (data: any) => {
      this.emitEvent({
        type: ObsEventType.SCENE_ITEM_TRANSFORM_CHANGED,
        timestamp: Date.now(),
        source: 'obs',
        payload: {
          sceneName: data.sceneName,
          sceneUuid: data.sceneUuid || '',
          sourceName: data.sourceName,
          sourceUuid: data.sourceUuid || '',
          sceneItemTransform: data.sceneItemTransform,
        },
      });
    }));

    // Source filter enabled changed
    this.obs.on('SourceFilterEnableStateChanged', createEventHandler('SourceFilterEnableStateChanged', (data: any) => {
      this.emitEvent({
        type: ObsEventType.SOURCE_FILTER_ENABLED_CHANGED,
        timestamp: Date.now(),
        source: 'obs',
        payload: {
          sourceName: data.sourceName,
          sourceUuid: data.sourceUuid || '',
          filterName: data.filterName,
          filterEnabled: data.filterEnabled,
        },
      });
    }));

    // Connection error
    this.obs.on('ConnectionError', createEventHandler('ConnectionError', (error: any) => {
      logger.error('OBS: connection error', error instanceof Error ? error : new Error(String(error)), {
        connector: 'obs',
      });
      this.setError(new Error(`OBS WebSocket error: ${error}`));
      void this.scheduleReconnect();
    }));

    // Connection closed
    this.obs.on('ConnectionClosed', createEventHandler('ConnectionClosed', () => {
      logger.warn('OBS: connection closed', {
        connector: 'obs',
      });
      if (this.status.connectionState === ConnectionState.CONNECTED) {
        void this.scheduleReconnect();
      }
    }));
  }

  /**
   * Change the current scene
   */
  async changeScene(command: ChangeSceneCommand): Promise<void> {
    if (!this.obs || this.status.connectionState !== ConnectionState.CONNECTED) {
      throw new Error('OBS connector not connected');
    }

    try {
      const logger = getLogger();
      logger.info('OBS: changing scene', {
        sceneName: command.sceneName,
        connector: 'obs',
      });

      await (this.obs.call as any)('SetCurrentProgramScene', {
        sceneName: command.sceneName,
      });

      if (command.transitionName || command.transitionDuration) {
        try {
          const transitionParams: Partial<SetCurrentSceneTransitionRequest> = {};
          if (command.transitionName) transitionParams.transitionName = command.transitionName;
          if (command.transitionDuration) transitionParams.transitionDuration = command.transitionDuration;
          
          await (this.obs.call as any)('SetCurrentSceneTransition', transitionParams);
        } catch (error) {
          const transitionError = new Error(
            `Failed to set transition: ${error instanceof Error ? error.message : String(error)}`
          );
          logger.error('OBS: failed to set transition', transitionError, {
            connector: 'obs',
            transitionName: command.transitionName,
          });
          throw transitionError;
        }
      }

      this.activeScene = command.sceneName;
    } catch (error) {
      const logger = getLogger();
      logger.error(
        'OBS: failed to change scene',
        error instanceof Error ? error : new Error(String(error)),
        {
          sceneName: command.sceneName,
          connector: 'obs',
        }
      );
      throw error;
    }
  }

  /**
   * Toggle source visibility in a scene
   */
  async toggleSourceVisibility(command: ToggleSourceVisibilityCommand): Promise<void> {
    if (!this.obs || this.status.connectionState !== ConnectionState.CONNECTED) {
      throw new Error('OBS connector not connected');
    }

    try {
      const logger = getLogger();
      logger.info('OBS: toggling source visibility', {
        sceneName: command.sceneName,
        sourceName: command.sourceName,
        visible: command.visible,
        connector: 'obs',
      });

      // Get scene items to find the source
      const sceneItems = await (this.obs.call as any)('GetSceneItemList', {
        sceneName: command.sceneName,
      });

      const item = (sceneItems as any).sceneItems.find(
        (si: any) => si.sourceName === command.sourceName
      );

      if (!item) {
        throw new Error(`Source ${command.sourceName} not found in scene ${command.sceneName}`);
      }

      // If visible not specified, toggle the current state
      const targetVisible = command.visible !== undefined ? command.visible : !item.sceneItemEnabled;

      // Set scene item enable state
      await (this.obs.call as any)('SetSceneItemEnableState', {
        sceneName: command.sceneName,
        sceneItemId: item.sceneItemId,
        sceneItemEnabled: targetVisible,
      });
    } catch (error) {
      const logger = getLogger();
      logger.error(
        'OBS: failed to toggle source visibility',
        error instanceof Error ? error : new Error(String(error)),
        {
          sceneName: command.sceneName,
          sourceName: command.sourceName,
          connector: 'obs',
        }
      );
      throw error;
    }
  }

  /**
   * Update text source content
   */
  async updateTextSource(command: UpdateTextSourceCommand): Promise<void> {
    if (!this.obs || this.status.connectionState !== ConnectionState.CONNECTED) {
      throw new Error('OBS connector not connected');
    }

    try {
      const logger = getLogger();
      logger.info('OBS: updating text source', {
        sceneName: command.sceneName,
        sourceName: command.sourceName,
        textLength: command.text.length,
        connector: 'obs',
      });

      // Update text source directly using SetSourceSettings
      // For GDI Text and Text (Freetype2), the property is 'text'
      const sourceSettings: Record<string, unknown> = {
        text: command.text,
      };

      await (this.obs.call as any)('SetSourceSettings', {
        sourceName: command.sourceName,
        sourceSettings: sourceSettings,
      });
    } catch (error) {
      const logger = getLogger();
      logger.error(
        'OBS: failed to update text source',
        error instanceof Error ? error : new Error(String(error)),
        {
          sceneName: command.sceneName,
          sourceName: command.sourceName,
          connector: 'obs',
        }
      );
      throw error;
    }
  }

  /**
   * Trigger a scene transition
   */
  async triggerTransition(command: TriggerTransitionCommand): Promise<void> {
    if (!this.obs || this.status.connectionState !== ConnectionState.CONNECTED) {
      throw new Error('OBS connector not connected');
    }

    try {
      const logger = getLogger();
      logger.info('OBS: triggering transition', {
        transitionName: command.transitionName,
        transitionDuration: command.transitionDuration,
        connector: 'obs',
      });

      if (command.transitionName || command.transitionDuration) {
        const params: Partial<SetCurrentSceneTransitionRequest> = {};
        if (command.transitionName) params.transitionName = command.transitionName;
        if (command.transitionDuration) params.transitionDuration = command.transitionDuration;
        
        await (this.obs.call as any)('SetCurrentSceneTransition', params);
      }

      // Trigger transition in studio mode if available
      try {
        await (this.obs.call as any)('TriggerStudioModeTransition');
      } catch {
        // Studio mode may not be enabled, that's okay
        logger.debug('OBS: studio mode transition not available', { connector: 'obs' });
      }
    } catch (error) {
      const logger = getLogger();
      logger.error(
        'OBS: failed to trigger transition',
        error instanceof Error ? error : new Error(String(error)),
        {
          connector: 'obs',
        }
      );
      throw error;
    }
  }

  /**
   * Get OBS status monitoring information
   */
  getObsStatus() {
    return {
      connectionState: this.status.connectionState,
      obsVersion: this.obsVersion,
      activeScene: this.activeScene,
      uptime: this.connectionStartTime ? Date.now() - this.connectionStartTime : 0,
      lastError: this.status.lastError,
      lastEventTimestamp: this.status.lastEventTimestamp,
      reconnectAttempts: this.status.reconnectAttempts,
    };
  }

  /**
   * Get connector name for logging
   */
  getConnectorName(): string {
    return 'OBS Studio';
  }
}
