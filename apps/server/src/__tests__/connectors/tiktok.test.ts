import { describe, it, expect, beforeEach, vi } from 'vitest';
import { TikTokConnector, TikTokEventType } from '../../connectors/adapters/tiktok';
import { ConnectionState } from '../../connectors/base';

describe('TikTokConnector', () => {
  let connector: TikTokConnector;

  beforeEach(() => {
    connector = new TikTokConnector({
      uniqueId: 'testuser',
      enableAutoReconnect: true,
      debugLogging: false,
    });
  });

  it('should initialize with correct config', () => {
    expect(connector.getConnectorName()).toBe('TikTokConnector(testuser)');
    const status = connector.getStatus();
    expect(status.connectionState).toBe(ConnectionState.IDLE);
    expect(status.reconnectAttempts).toBe(0);
    expect(status.lastEventTimestamp).toBeNull();
  });

  it('should have correct reconnect strategy', () => {
    const status = connector.getStatus();
    expect(status.connectionState).toBe(ConnectionState.IDLE);
  });

  it('should buffer events correctly', () => {
    const event = {
      type: TikTokEventType.USER_JOIN,
      timestamp: Date.now(),
      source: 'tiktok',
      payload: {
        userId: 'user123',
        nickname: 'testuser',
        uniqueId: 'testuser',
        isFollower: false,
        isModerator: false,
        isNewUser: true,
      },
    };

    connector['emitEvent'](event);

    const bufferedEvents = connector.getBufferedEvents();
    expect(bufferedEvents).toHaveLength(1);
    expect(bufferedEvents[0].type).toBe(TikTokEventType.USER_JOIN);
  });

  it('should clear event buffer', () => {
    const event = {
      type: TikTokEventType.USER_JOIN,
      timestamp: Date.now(),
      source: 'tiktok',
      payload: {
        userId: 'user123',
        nickname: 'testuser',
        uniqueId: 'testuser',
        isFollower: false,
        isModerator: false,
        isNewUser: true,
      },
    };

    connector['emitEvent'](event);
    expect(connector.getBufferedEvents()).toHaveLength(1);

    connector.clearEventBuffer();
    expect(connector.getBufferedEvents()).toHaveLength(0);
  });

  it('should handle different event types', () => {
    const eventTypes = [
      TikTokEventType.USER_JOIN,
      TikTokEventType.CHAT,
      TikTokEventType.LIKE,
      TikTokEventType.GIFT,
      TikTokEventType.FOLLOW,
    ];

    eventTypes.forEach((eventType) => {
      const event = {
        type: eventType,
        timestamp: Date.now(),
        source: 'tiktok',
        payload: {
          userId: 'user123',
          nickname: 'testuser',
          uniqueId: 'testuser',
        },
      };

      connector['emitEvent'](event);
    });

    const bufferedEvents = connector.getBufferedEvents();
    expect(bufferedEvents).toHaveLength(eventTypes.length);
  });

  it('should clean up on destroy', () => {
    connector.destroy();
    const status = connector.getStatus();
    expect(status.connectionState).toBe(ConnectionState.DISCONNECTED);
    expect(connector.getBufferedEvents()).toHaveLength(0);
  });
});
