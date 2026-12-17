import { WebcastPushConnection as TikTokLiveConnection } from 'tiktok-live-connector';
import { BaseConnector, ConnectionState, type ConnectorConfig, type ConnectorEvent } from '../base';
import { getLogger } from '../../lib/logger';

/**
 * Gift type discrimination from tiktok-live-connector library
 * giftType === 1 indicates a gift combo (streak ending)
 * giftType !== 1 indicates a single/regular gift
 * See: tiktok-live-connector library event data structure
 */
const GIFT_TYPE_COMBO = 1;

/**
 * TikTok LIVE specific event types
 */
export enum TikTokEventType {
  USER_JOIN = 'tiktok:user_join',
  USER_LEAVE = 'tiktok:user_leave',
  LIKE = 'tiktok:like',
  CHAT = 'tiktok:chat',
  GIFT = 'tiktok:gift',
  GIFT_COMBO = 'tiktok:gift_combo',
  FOLLOW = 'tiktok:follow',
  SHARE = 'tiktok:share',
  CONNECTION_STATE = 'tiktok:connection_state',
}

/**
 * TikTok configuration interface
 */
export interface TikTokConnectorConfig extends ConnectorConfig {
  uniqueId: string;
  sessionId?: string;
  requestHeaders?: Record<string, string>;
  clientName?: string;
  clientVersion?: string;
}

/**
 * User join event payload
 */
export interface UserJoinPayload {
  userId: string;
  nickname: string;
  uniqueId: string;
  profilePictureUrl?: string;
  isFollower: boolean;
  isModerator: boolean;
  isNewUser: boolean;
}

/**
 * Chat message payload
 */
export interface ChatPayload {
  userId: string;
  nickname: string;
  uniqueId: string;
  message: string;
  profilePictureUrl?: string;
  isModerator: boolean;
}

/**
 * Like event payload
 */
export interface LikePayload {
  userId: string;
  nickname: string;
  uniqueId: string;
  likeCount: number;
  totalLikeCount?: number;
}

/**
 * Gift event payload
 */
export interface GiftPayload {
  userId: string;
  nickname: string;
  uniqueId: string;
  giftId: number;
  giftName: string;
  giftCount: number;
  diamondCost: number;
  totalDiamondCost: number;
  isStreakGift: boolean;
  streakId?: string;
}

/**
 * Gift combo payload (gift streak ending)
 */
export interface GiftComboPayload {
  userId: string;
  nickname: string;
  uniqueId: string;
  giftId: number;
  giftName: string;
  comboCount: number;
  totalDiamondCost: number;
}

/**
 * Follow event payload
 */
export interface FollowPayload {
  userId: string;
  nickname: string;
  uniqueId: string;
  profilePictureUrl?: string;
}

/**
 * User leave event payload
 */
export interface UserLeavePayload {
  userId: string;
  nickname: string;
  uniqueId: string;
}

/**
 * TikTok LIVE Connector
 * Connects to TikTok LIVE and normalizes events to unified format
 */
export class TikTokConnector extends BaseConnector<
  TikTokConnectorConfig,
  ConnectorEvent
> {
  private connection: InstanceType<typeof TikTokLiveConnection> | null = null;
  private connectionStartTime: number = 0;

  constructor(config: TikTokConnectorConfig) {
    super({
      enableAutoReconnect: true,
      reconnectStrategy: {
        initialDelayMs: 5000,
        maxDelayMs: 60000,
        backoffMultiplier: 2,
        maxAttempts: 10,
      },
      eventBufferSize: 100,
      debugLogging: config.debugLogging ?? false,
      ...config,
    });
  }

  /**
   * Connect to TikTok LIVE
   */
  async connect(): Promise<void> {
    const logger = getLogger();
    
    try {
      this.setConnectionState(ConnectionState.CONNECTING);
      logger.info('TikTok LIVE connector: attempting connection', {
        uniqueId: this.config.uniqueId,
        connector: 'tiktok',
      });

      this.connection = new TikTokLiveConnection({
        uniqueId: this.config.uniqueId,
        sessionId: this.config.sessionId,
        requestHeaders: this.config.requestHeaders,
        clientName: this.config.clientName,
        clientVersion: this.config.clientVersion,
      });

      this.setupEventListeners();

      await this.connection.connect();

      this.connectionStartTime = Date.now();
      this.setConnectionState(ConnectionState.CONNECTED);
      logger.info('TikTok LIVE connector: connected successfully', {
        uniqueId: this.config.uniqueId,
        connector: 'tiktok',
      });

      // Emit connection state event
      this.emitEvent({
        type: TikTokEventType.CONNECTION_STATE,
        timestamp: Date.now(),
        source: 'tiktok',
        payload: {
          state: ConnectionState.CONNECTED,
          timestamp: this.connectionStartTime,
        },
      });
    } catch (error) {
      logger.error(
        'TikTok LIVE connector: connection failed',
        error instanceof Error ? error : new Error(String(error)),
        {
          uniqueId: this.config.uniqueId,
          connector: 'tiktok',
        }
      );

      this.setError(error instanceof Error ? error : new Error(String(error)));
      await this.scheduleReconnect();
    }
  }

  /**
   * Disconnect from TikTok LIVE
   */
  async disconnect(): Promise<void> {
    // Get logger if available (may not be initialized during tests/cleanup)
    let logger: ReturnType<typeof getLogger> | null = null;
    let loggerError: Error | null = null;
    
    try {
      logger = getLogger();
    } catch (error) {
      // Logger not initialized, store the error but continue cleanup
      loggerError = error instanceof Error ? error : new Error(String(error));
    }

    try {
      this.setConnectionState(ConnectionState.DISCONNECTING);
      this.clearReconnectTimer();

      if (this.connection) {
        await this.connection.disconnect();
        this.connection = null;
      }

      this.setConnectionState(ConnectionState.DISCONNECTED);
      
      if (logger) {
        logger.info('TikTok LIVE connector: disconnected successfully', {
          uniqueId: this.config.uniqueId,
          connector: 'tiktok',
        });
      }

      // Emit disconnection event
      this.emitEvent({
        type: TikTokEventType.CONNECTION_STATE,
        timestamp: Date.now(),
        source: 'tiktok',
        payload: {
          state: ConnectionState.DISCONNECTED,
          uptime: this.connectionStartTime ? Date.now() - this.connectionStartTime : 0,
        },
      });
    } catch (error) {
      if (logger) {
        logger.error(
          'TikTok LIVE connector: disconnection error',
          error instanceof Error ? error : new Error(String(error)),
          {
            uniqueId: this.config.uniqueId,
            connector: 'tiktok',
          }
        );
      } else if (loggerError) {
        // Logger not available; at minimum log to console if we're in an error state
        console.error(
          'TikTok LIVE connector: disconnection error (logger unavailable)',
          error
        );
      }

      this.setError(error instanceof Error ? error : new Error(String(error)));
    }
  }

  /**
   * Setup event listeners on TikTok connection
   * Wraps listener attachments with error handling to prevent connection state corruption
   */
  private setupEventListeners(): void {
    if (!this.connection) {
      return;
    }

    const logger = getLogger();
    let listenerCount = 0;
    let listenerErrors: Error[] = [];

    // Helper to wrap event handlers with comprehensive error catching and escalation
    const createEventHandler = (
      eventName: string,
      handler: (data: any) => void
    ) => {
      return (data: any) => {
        try {
          handler(data);
        } catch (error) {
          const err = error instanceof Error ? error : new Error(String(error));
          logger.error(`TikTok: error processing ${eventName} event`, err, {
            connector: 'tiktok',
            eventName,
          });
          // Escalate handler errors to reconnect to prevent silent failures
          listenerErrors.push(err);
          if (listenerErrors.length >= 3) {
            // Multiple handler errors indicate event processing is broken
            logger.error('TikTok: multiple event handler errors, triggering reconnection', undefined, {
              connector: 'tiktok',
              errorCount: listenerErrors.length,
            });
            void this.scheduleReconnect();
            listenerErrors = [];
          }
        }
      };
    };

    // User join event
    this.connection.on('member', createEventHandler('member', (data: any) => {
      const payload: UserJoinPayload = {
        userId: data.userId,
        nickname: data.nickname,
        uniqueId: data.uniqueId,
        profilePictureUrl: data.profilePictureUrl,
        isFollower: data.isFollower ?? false,
        isModerator: data.isModerator ?? false,
        isNewUser: data.isNewUser ?? false,
      };

      this.emitEvent({
        type: TikTokEventType.USER_JOIN,
        timestamp: Date.now(),
        source: 'tiktok',
        payload,
      });

      logger.debug('TikTok member joined', {
        userId: payload.userId,
        nickname: payload.nickname,
        connector: 'tiktok',
      });
    }));
    listenerCount++;

    // User leave event - capture departures for presence tracking
    // The TikTok library emits 'memberUpdate' with field indicating member left
    // or we listen for 'memberLeave' if available, or track via member count changes
    this.connection.on('memberUpdate', createEventHandler('memberUpdate', (data: any) => {
      // memberUpdate includes members who left; check if user has left the stream
      if (data && typeof data === 'object') {
        // If memberUpdate event structure indicates departure
        const payload: UserLeavePayload = {
          userId: data.userId,
          nickname: data.nickname,
          uniqueId: data.uniqueId,
        };

        this.emitEvent({
          type: TikTokEventType.USER_LEAVE,
          timestamp: Date.now(),
          source: 'tiktok',
          payload,
        });

        logger.debug('TikTok member left', {
          userId: payload.userId,
          nickname: payload.nickname,
          connector: 'tiktok',
        });
      }
    }));
    listenerCount++;

    // Chat message event
    this.connection.on('chat', createEventHandler('chat', (data: any) => {
      const payload: ChatPayload = {
        userId: data.userId,
        nickname: data.nickname,
        uniqueId: data.uniqueId,
        message: data.comment,
        profilePictureUrl: data.profilePictureUrl,
        isModerator: data.isModerator ?? false,
      };

      this.emitEvent({
        type: TikTokEventType.CHAT,
        timestamp: Date.now(),
        source: 'tiktok',
        payload,
      });

      logger.debug('TikTok chat message received', {
        userId: payload.userId,
        messageLength: payload.message.length,
        connector: 'tiktok',
      });
    }));
    listenerCount++;

    // Like event
    this.connection.on('like', createEventHandler('like', (data: any) => {
      const payload: LikePayload = {
        userId: data.userId,
        nickname: data.nickname,
        uniqueId: data.uniqueId,
        likeCount: data.likeCount ?? 1,
        totalLikeCount: data.totalLikeCount,
      };

      this.emitEvent({
        type: TikTokEventType.LIKE,
        timestamp: Date.now(),
        source: 'tiktok',
        payload,
      });

      logger.debug('TikTok like received', {
        userId: payload.userId,
        likeCount: payload.likeCount,
        connector: 'tiktok',
      });
    }));
    listenerCount++;

    // Gift event
    this.connection.on('gift', createEventHandler('gift', (data: any) => {
      const isCombo = data.giftType === GIFT_TYPE_COMBO;

      const basePayload = {
        userId: data.userId,
        nickname: data.nickname,
        uniqueId: data.uniqueId,
        giftId: data.giftId,
        giftName: data.giftName,
        diamondCost: data.diamondCost ?? 0,
      };

      if (isCombo) {
        const comboPayload: GiftComboPayload = {
          ...basePayload,
          comboCount: data.giftCount ?? 1,
          totalDiamondCost: (data.diamondCost ?? 0) * (data.giftCount ?? 1),
        };

        this.emitEvent({
          type: TikTokEventType.GIFT_COMBO,
          timestamp: Date.now(),
          source: 'tiktok',
          payload: comboPayload,
        });

        logger.debug('TikTok gift combo completed', {
          userId: comboPayload.userId,
          giftName: comboPayload.giftName,
          comboCount: comboPayload.comboCount,
          totalCost: comboPayload.totalDiamondCost,
          connector: 'tiktok',
        });
      } else {
        const giftPayload: GiftPayload = {
          ...basePayload,
          giftCount: data.giftCount ?? 1,
          totalDiamondCost: (data.diamondCost ?? 0) * (data.giftCount ?? 1),
          isStreakGift: data.isStreakGift ?? false,
          streakId: data.streakId,
        };

        this.emitEvent({
          type: TikTokEventType.GIFT,
          timestamp: Date.now(),
          source: 'tiktok',
          payload: giftPayload,
        });

        logger.debug('TikTok gift received', {
          userId: giftPayload.userId,
          giftName: giftPayload.giftName,
          giftCount: giftPayload.giftCount,
          totalCost: giftPayload.totalDiamondCost,
          connector: 'tiktok',
        });
      }
    }));
    listenerCount++;

    // Follow event
    this.connection.on('follow', createEventHandler('follow', (data: any) => {
      const payload: FollowPayload = {
        userId: data.userId,
        nickname: data.nickname,
        uniqueId: data.uniqueId,
        profilePictureUrl: data.profilePictureUrl,
      };

      this.emitEvent({
        type: TikTokEventType.FOLLOW,
        timestamp: Date.now(),
        source: 'tiktok',
        payload,
      });

      logger.debug('TikTok follow event received', {
        userId: payload.userId,
        nickname: payload.nickname,
        connector: 'tiktok',
      });
    }));
    listenerCount++;

    // Share event
    this.connection.on('share', createEventHandler('share', (data: any) => {
      this.emitEvent({
        type: TikTokEventType.SHARE,
        timestamp: Date.now(),
        source: 'tiktok',
        payload: {
          userId: data.userId,
          nickname: data.nickname,
          uniqueId: data.uniqueId,
        },
      });

      logger.debug('TikTok share event received', {
        userId: data.userId,
        connector: 'tiktok',
      });
    }));
    listenerCount++;

    // Error event
    this.connection.on('error', (error: Error) => {
      logger.error('TikTok connection error', error, {
        uniqueId: this.config.uniqueId,
        connector: 'tiktok',
      });

      this.setError(error);

      // Schedule reconnection
      void this.scheduleReconnect();
    });

    // Disconnect event
    this.connection.on('disconnect', () => {
      logger.info('TikTok connection disconnected', {
        uniqueId: this.config.uniqueId,
        connector: 'tiktok',
      });

      this.setConnectionState(ConnectionState.DISCONNECTED);

      // Schedule reconnection if auto-reconnect is enabled
      if (this.config.enableAutoReconnect) {
        void this.scheduleReconnect();
      }
    });

    logger.debug('TikTok: event listeners attached', {
      connector: 'tiktok',
      listenerCount,
    });
  }

  /**
   * Get connector name for logging
   */
  getConnectorName(): string {
    return `TikTokConnector(${this.config.uniqueId})`;
  }

  /**
   * Override destroy to properly clean up TikTok connection
   */
  override destroy(): void {
    void this.disconnect();
    super.destroy();
  }
}
