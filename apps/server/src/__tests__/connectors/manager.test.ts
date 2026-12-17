import { describe, it, expect, beforeEach, vi } from 'vitest';
import { ConnectorManager, type AggregatedConnectorStatus } from '../../connectors/manager';
import {
  BaseConnector,
  ConnectionState,
  type ConnectorConfig,
  type ConnectorEvent,
} from '../../connectors/base';
import { TypedEventBus } from '../../core/event-bus';

// Mock connector for testing
class MockConnector extends BaseConnector {
  async connect(): Promise<void> {
    this.setConnectionState(ConnectionState.CONNECTING);
    await new Promise((resolve) => setTimeout(resolve, 10));
    this.setConnectionState(ConnectionState.CONNECTED);
  }

  async disconnect(): Promise<void> {
    this.setConnectionState(ConnectionState.DISCONNECTING);
    this.clearReconnectTimer();
    this.setConnectionState(ConnectionState.DISCONNECTED);
  }

  getConnectorName(): string {
    return 'MockConnector';
  }

  // Helper for testing: emit a test event
  emitTestEvent(type: string, payload: unknown = {}): void {
    this.emitEvent({
      type,
      timestamp: Date.now(),
      source: 'mock',
      payload,
    });
  }
}

describe('ConnectorManager', () => {
  let manager: ConnectorManager;
  let eventBus: TypedEventBus;
  let mockConnector1: MockConnector;
  let mockConnector2: MockConnector;

  beforeEach(() => {
    eventBus = new TypedEventBus();
    manager = new ConnectorManager(eventBus, {
      enableAutoReconnect: true,
      debugLogging: false,
    });

    mockConnector1 = new MockConnector({
      enableAutoReconnect: true,
    });
    mockConnector2 = new MockConnector({
      enableAutoReconnect: true,
    });
  });

  it('should initialize manager with empty state', () => {
    expect(manager.getConnectorIds()).toHaveLength(0);

    const status = manager.getAggregatedStatus();
    expect(status.totalConnectors).toBe(0);
    expect(status.activeConnectors).toBe(0);
    expect(status.eventMetrics.totalEventsEmitted).toBe(0);
  });

  it('should register connectors', () => {
    manager.registerConnector('connector1', mockConnector1);
    manager.registerConnector('connector2', mockConnector2);

    expect(manager.getConnectorIds()).toHaveLength(2);
    expect(manager.hasConnector('connector1')).toBe(true);
    expect(manager.hasConnector('connector2')).toBe(true);
  });

  it('should get connector status', () => {
    manager.registerConnector('connector1', mockConnector1);

    const status = manager.getConnectorStatus('connector1');
    expect(status).not.toBeNull();
    expect(status?.connectionState).toBe(ConnectionState.IDLE);
    expect(status?.reconnectAttempts).toBe(0);
  });

  it('should return null for non-existent connector', () => {
    const status = manager.getConnectorStatus('nonexistent');
    expect(status).toBeNull();
  });

  it('should initialize all registered connectors', async () => {
    manager.registerConnector('connector1', mockConnector1);
    manager.registerConnector('connector2', mockConnector2);

    await manager.initialize();

    const status1 = manager.getConnectorStatus('connector1');
    const status2 = manager.getConnectorStatus('connector2');

    expect(status1?.connectionState).toBe(ConnectionState.CONNECTED);
    expect(status2?.connectionState).toBe(ConnectionState.CONNECTED);
  });

  it('should track active connectors', async () => {
    manager.registerConnector('connector1', mockConnector1);
    manager.registerConnector('connector2', mockConnector2);

    await manager.initialize();

    const aggregated = manager.getAggregatedStatus();
    expect(aggregated.totalConnectors).toBe(2);
    expect(aggregated.activeConnectors).toBe(2);
  });

  it('should aggregate events from connectors', async () => {
    let publishedEvents = 0;
    eventBus.subscribe(() => {
      publishedEvents++;
    });

    manager.registerConnector('connector1', mockConnector1);
    await manager.initialize();

    // Emit test events
    mockConnector1.emitTestEvent('test.event', { data: 'test1' });
    mockConnector1.emitTestEvent('test.event', { data: 'test2' });

    // Allow async event processing
    await new Promise((resolve) => setTimeout(resolve, 50));

    const aggregated = manager.getAggregatedStatus();
    expect(aggregated.eventMetrics.totalEventsEmitted).toBe(2);
    expect(publishedEvents).toBe(2);
  });

  it('should track event metrics by connector', async () => {
    manager.registerConnector('connector1', mockConnector1);
    manager.registerConnector('connector2', mockConnector2);

    await manager.initialize();

    mockConnector1.emitTestEvent('event1', {});
    mockConnector1.emitTestEvent('event2', {});
    mockConnector2.emitTestEvent('event3', {});

    await new Promise((resolve) => setTimeout(resolve, 50));

    const aggregated = manager.getAggregatedStatus();
    expect(aggregated.eventMetrics.eventsByConnector.get('connector1')).toBe(2);
    expect(aggregated.eventMetrics.eventsByConnector.get('connector2')).toBe(1);
  });

  it('should track last event timestamp', async () => {
    manager.registerConnector('connector1', mockConnector1);

    await manager.initialize();

    const beforeTimestamp = Date.now();
    mockConnector1.emitTestEvent('event', {});
    const afterTimestamp = Date.now();

    await new Promise((resolve) => setTimeout(resolve, 50));

    const aggregated = manager.getAggregatedStatus();
    expect(aggregated.eventMetrics.lastEventTimestamp).not.toBeNull();
    if (aggregated.eventMetrics.lastEventTimestamp) {
      expect(aggregated.eventMetrics.lastEventTimestamp).toBeGreaterThanOrEqual(beforeTimestamp);
      expect(aggregated.eventMetrics.lastEventTimestamp).toBeLessThanOrEqual(afterTimestamp);
    }
  });

  it('should shutdown all connectors', async () => {
    manager.registerConnector('connector1', mockConnector1);
    manager.registerConnector('connector2', mockConnector2);

    await manager.initialize();

    let status1 = manager.getConnectorStatus('connector1');
    let status2 = manager.getConnectorStatus('connector2');
    expect(status1?.connectionState).toBe(ConnectionState.CONNECTED);
    expect(status2?.connectionState).toBe(ConnectionState.CONNECTED);

    await manager.shutdown();

    status1 = manager.getConnectorStatus('connector1');
    status2 = manager.getConnectorStatus('connector2');
    expect(status1).toBeNull();
    expect(status2).toBeNull();
    expect(manager.getConnectorIds()).toHaveLength(0);
  });

  it('should trigger manual reconnect', async () => {
    manager.registerConnector('connector1', mockConnector1);

    await manager.initialize();
    let status = manager.getConnectorStatus('connector1');
    expect(status?.connectionState).toBe(ConnectionState.CONNECTED);

    await manager.reconnect('connector1');

    status = manager.getConnectorStatus('connector1');
    expect(status?.connectionState).toBe(ConnectionState.CONNECTED);
  });

  it('should throw error when reconnecting non-existent connector', async () => {
    await expect(manager.reconnect('nonexistent')).rejects.toThrow();
  });

  it('should track uptime', async () => {
    manager.registerConnector('connector1', mockConnector1);

    const beforeInit = Date.now();
    await manager.initialize();
    const afterInit = Date.now();

    await new Promise((resolve) => setTimeout(resolve, 50));

    const aggregated = manager.getAggregatedStatus();
    expect(aggregated.uptime).toBeGreaterThanOrEqual(50);
    expect(aggregated.uptime).toBeLessThanOrEqual(500);
  });

  it('should handle duplicate connector registration', () => {
    manager.registerConnector('connector1', mockConnector1);
    expect(manager.getConnectorIds()).toHaveLength(1);

    manager.registerConnector('connector1', mockConnector2);
    expect(manager.getConnectorIds()).toHaveLength(1);
    expect(manager.getConnectorStatus('connector1')).not.toBeNull();
  });

  it('should handle connector with no events', async () => {
    manager.registerConnector('connector1', mockConnector1);

    await manager.initialize();

    const aggregated = manager.getAggregatedStatus();
    expect(aggregated.eventMetrics.totalEventsEmitted).toBe(0);
    expect(aggregated.eventMetrics.lastEventTimestamp).toBeNull();
  });

  it('should maintain connector status snapshot', async () => {
    manager.registerConnector('connector1', mockConnector1);

    await manager.initialize();

    const status = manager.getConnectorStatus('connector1');
    expect(status).not.toBeNull();

    // Modify the status object
    if (status) {
      (status as any).connectionState = ConnectionState.ERROR;
    }

    // Original should not be modified
    const newStatus = manager.getConnectorStatus('connector1');
    expect(newStatus?.connectionState).toBe(ConnectionState.CONNECTED);
  });

  it('should track event metrics correctly across multiple events', async () => {
    manager.registerConnector('connector1', mockConnector1);

    await manager.initialize();

    for (let i = 0; i < 10; i++) {
      mockConnector1.emitTestEvent(`event.${i}`, { index: i });
    }

    await new Promise((resolve) => setTimeout(resolve, 100));

    const aggregated = manager.getAggregatedStatus();
    expect(aggregated.eventMetrics.totalEventsEmitted).toBe(10);
    expect(aggregated.eventMetrics.eventsByConnector.get('connector1')).toBe(10);
  });
});
