import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  BaseConnector,
  ConnectionState,
  type ConnectorConfig,
  type ConnectorEvent,
} from '../../connectors/base';

// Test implementation
class TestConnector extends BaseConnector {
  async connect(): Promise<void> {
    this.setConnectionState(ConnectionState.CONNECTING);
    // Simulate connection
    this.setConnectionState(ConnectionState.CONNECTED);
  }

  async disconnect(): Promise<void> {
    this.setConnectionState(ConnectionState.DISCONNECTING);
    this.clearReconnectTimer();
    this.setConnectionState(ConnectionState.DISCONNECTED);
  }

  getConnectorName(): string {
    return 'TestConnector';
  }
}

describe('BaseConnector', () => {
  let connector: TestConnector;

  beforeEach(() => {
    connector = new TestConnector({
      enableAutoReconnect: true,
      debugLogging: false,
    });
  });

  it('should initialize with correct default status', () => {
    const status = connector.getStatus();
    expect(status.connectionState).toBe(ConnectionState.IDLE);
    expect(status.reconnectAttempts).toBe(0);
    expect(status.lastEventTimestamp).toBe(null);
    expect(status.lastError).toBe(null);
  });

  it('should change connection state', async () => {
    await connector.connect();
    const status = connector.getStatus();
    expect(status.connectionState).toBe(ConnectionState.CONNECTED);
  });

  it('should buffer events', () => {
    const event: ConnectorEvent = {
      type: 'test.event',
      timestamp: Date.now(),
      source: 'TestConnector',
      payload: { data: 'test' },
    };

    connector['emitEvent'](event);
    const buffered = connector.getBufferedEvents();
    expect(buffered).toHaveLength(1);
    expect(buffered[0]).toEqual(event);
  });

  it('should clear event buffer', () => {
    const event: ConnectorEvent = {
      type: 'test.event',
      timestamp: Date.now(),
      source: 'TestConnector',
      payload: { data: 'test' },
    };

    connector['emitEvent'](event);
    connector.clearEventBuffer();
    expect(connector.getBufferedEvents()).toHaveLength(0);
  });

  it('should handle errors', () => {
    const error = new Error('Test error');
    let emittedError: Error | null = null;

    connector.on('error', (err) => {
      emittedError = err;
    });

    connector['setError'](error);
    const status = connector.getStatus();

    expect(status.connectionState).toBe(ConnectionState.ERROR);
    expect(status.lastError).toEqual(error);
    expect(emittedError).toEqual(error);
  });

  it('should clean up on destroy', () => {
    const event: ConnectorEvent = {
      type: 'test.event',
      timestamp: Date.now(),
      source: 'TestConnector',
      payload: {},
    };

    connector['emitEvent'](event);
    connector.destroy();

    expect(connector.getBufferedEvents()).toHaveLength(0);
    expect((connector as any).listenerCount?.()).toBe(0);
  });
});
