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

// Future adapters
// export { OBSConnector } from './adapters/obs';
// export { YoutubeConnector } from './adapters/youtube';
