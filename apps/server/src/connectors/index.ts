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

// Manager
export {
  ConnectorManager,
  type ConnectorManagerConfig,
  type AggregatedConnectorStatus,
} from './manager';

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
  type RecordingStateChangedPayload,
  type StreamingStateChangedPayload,
  type UpdateTextSourceCommand,
  type ChangeSceneCommand,
  type ToggleSourceVisibilityCommand,
  type TriggerTransitionCommand,
} from './adapters/obs';

// Webhook adapters for donation services
export {
  WebhookAdapter,
  SaweriaWebhookAdapter,
  TrakteerWebhookAdapter,
  SociabuzzWebhookAdapter,
  type DonationPayload,
  type WebhookValidationResult,
} from './adapters/webhook';

export { createSaweriaAdapter } from './adapters/saweria';
export { createTrakteerAdapter } from './adapters/trakteer';
export { createSociabuzzAdapter } from './adapters/sociabuzz';

// Future adapters
// export { YoutubeConnector } from './adapters/youtube';
