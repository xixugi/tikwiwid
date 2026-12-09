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

// Adapters will be exported here as they are implemented
// export { TikTokConnector } from './adapters/tiktok';
// export { OBSConnector } from './adapters/obs';
// export { YoutubeConnector } from './adapters/youtube';
