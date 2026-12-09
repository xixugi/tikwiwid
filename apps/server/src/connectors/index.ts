/**
 * Connectors module - exports all adapter implementations
 * Phase 2: Connector architecture foundation
 */

export {
  BaseConnector,
  ConnectionState,
  type ConnectorConfig,
  type ConnectorEvent,
  type ConnectorStatus,
  type ReconnectStrategy,
} from './base';

// Adapters
export {
  TikTokConnector,
  TikTokEventType,
  type TikTokConnectorConfig,
  type UserJoinPayload,
  type ChatPayload,
  type LikePayload,
  type GiftPayload,
  type GiftComboPayload,
  type FollowPayload,
} from './adapters/tiktok';

export {
  ObsConnector,
  ObsEventType,
  type ObsConnectorConfig,
  type SceneChangedPayload,
  type SourceVisibilityChangedPayload,
  type SourceActiveChangedPayload,
  type RecordingStateChangedPayload,
  type StreamingStateChangedPayload,
  type UpdateTextSourceCommand,
  type ChangeSceneCommand,
  type ToggleSourceVisibilityCommand,
  type TriggerTransitionCommand,
} from './adapters/obs';

// Future adapters
// export { YoutubeConnector } from './adapters/youtube';
