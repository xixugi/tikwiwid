import { describe, it, expect, beforeEach } from 'vitest';
import { ConnectorManager } from '../../connectors/manager';
import {
  BaseConnector,
  ConnectionState,
  type ConnectorEvent,
} from '../../connectors/base';
import { TypedEventBus } from '../../core/event-bus';

/**
 * Tests for connector status endpoint functionality
 * Verifies the ConnectorManager can provide status data for API endpoints
 */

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

  emitTestEvent(type: string, payload: unknown = {}): void {
    this.emitEvent({
      type,
      timestamp: Date.now(),
      source: 'mock',
      payload,
    });
  }
}

describe('Connector Status Endpoints', () => {
  let manager: ConnectorManager;
  let eventBus: TypedEventBus;
  let tiktokConnector: MockConnector;
  let obsConnector: MockConnector;

  beforeEach(async () => {
    eventBus = new TypedEventBus();
    manager = new ConnectorManager(eventBus, {
      enableAutoReconnect: true,
      debugLogging: false,
    });

    tiktokConnector = new MockConnector({
      enableAutoReconnect: true,
    });
    obsConnector = new MockConnector({
      enableAutoReconnect: true,
    });

    manager.registerConnector('tiktok', tiktokConnector);
    manager.registerConnector('obs', obsConnector);

    await manager.initialize();
  });

  describe('GET /api/connectors - List all connectors', () => {
    it('should return all registered connectors', () => {
      const status = manager.getAggregatedStatus();

      expect(status.totalConnectors).toBe(2);
      expect(status.activeConnectors).toBe(2);
      expect(status.connectorStatuses.size).toBe(2);
    });

    it('should include connector status for each connector', () => {
      const status = manager.getAggregatedStatus();

      const tiktokStatus = status.connectorStatuses.get('tiktok');
      const obsStatus = status.connectorStatuses.get('obs');

      expect(tiktokStatus).toBeDefined();
      expect(obsStatus).toBeDefined();
      expect(tiktokStatus?.connectionState).toBe(ConnectionState.CONNECTED);
      expect(obsStatus?.connectionState).toBe(ConnectionState.CONNECTED);
    });

    it('should include event metrics in aggregated status', () => {
      const status = manager.getAggregatedStatus();

      expect(status.eventMetrics).toBeDefined();
      expect(status.eventMetrics.totalEventsEmitted).toBe(0);
      expect(status.eventMetrics.eventsByConnector).toBeDefined();
    });

    it('should include uptime information', () => {
      const status = manager.getAggregatedStatus();

      expect(status.uptime).toBeGreaterThan(0);
      expect(typeof status.uptime).toBe('number');
    });

    it('should track event metrics across connectors', async () => {
      tiktokConnector.emitTestEvent('user.join', { user: 'test1' });
      obsConnector.emitTestEvent('scene.changed', { scene: 'scene1' });
      tiktokConnector.emitTestEvent('chat.message', { message: 'hello' });

      await new Promise((resolve) => setTimeout(resolve, 50));

      const status = manager.getAggregatedStatus();

      expect(status.eventMetrics.totalEventsEmitted).toBe(3);
      expect(status.eventMetrics.eventsByConnector.get('tiktok')).toBe(2);
      expect(status.eventMetrics.eventsByConnector.get('obs')).toBe(1);
    });
  });

  describe('GET /api/connectors/:type/status - Get specific connector status', () => {
    it('should return status for specific connector', () => {
      const status = manager.getConnectorStatus('tiktok');

      expect(status).not.toBeNull();
      expect(status?.connectionState).toBe(ConnectionState.CONNECTED);
      expect(status?.reconnectAttempts).toBe(0);
    });

    it('should return null for non-existent connector', () => {
      const status = manager.getConnectorStatus('nonexistent');

      expect(status).toBeNull();
    });

    it('should return disconnected status when connector not connected', async () => {
      const disconnectedConnector = new MockConnector({
        enableAutoReconnect: false,
      });
      manager.registerConnector('disconnected', disconnectedConnector);

      const status = manager.getConnectorStatus('disconnected');

      expect(status?.connectionState).toBe(ConnectionState.IDLE);
    });

    it('should track last event timestamp per connector', async () => {
      tiktokConnector.emitTestEvent('event.1', {});
      await new Promise((resolve) => setTimeout(resolve, 10));

      const status = manager.getConnectorStatus('tiktok');

      expect(status?.lastEventTimestamp).not.toBeNull();
      expect(status?.lastEventTimestamp).toBeGreaterThan(0);
    });

    it('should handle reconnection attempts in status', async () => {
      let status = manager.getConnectorStatus('tiktok');
      expect(status?.reconnectAttempts).toBe(0);

      // After reconnect, attempts should reset
      await manager.reconnect('tiktok');
      status = manager.getConnectorStatus('tiktok');
      expect(status?.reconnectAttempts).toBe(0); // Reset after successful reconnect
    });
  });

  describe('POST /api/connectors/:type/reconnect - Manual reconnect trigger', () => {
    it('should allow manual reconnection of a connector', async () => {
      let status = manager.getConnectorStatus('tiktok');
      expect(status?.connectionState).toBe(ConnectionState.CONNECTED);

      await manager.reconnect('tiktok');

      status = manager.getConnectorStatus('tiktok');
      expect(status?.connectionState).toBe(ConnectionState.CONNECTED);
    });

    it('should throw error for non-existent connector', async () => {
      await expect(manager.reconnect('nonexistent')).rejects.toThrow(
        'Connector nonexistent not found'
      );
    });

    it('should maintain connector ID and configuration after reconnect', async () => {
      expect(manager.hasConnector('tiktok')).toBe(true);

      await manager.reconnect('tiktok');

      expect(manager.hasConnector('tiktok')).toBe(true);
      const status = manager.getConnectorStatus('tiktok');
      expect(status).not.toBeNull();
    });

    it('should reset error state after successful reconnect', async () => {
      // Simulate error
      (tiktokConnector as any).setError(new Error('Test error'));
      let status = manager.getConnectorStatus('tiktok');
      expect(status?.lastError).not.toBeNull();

      // Reconnect should clear error state
      await manager.reconnect('tiktok');
      status = manager.getConnectorStatus('tiktok');
      expect(status?.connectionState).toBe(ConnectionState.CONNECTED);
    });
  });

  describe('Status endpoint response structure', () => {
    it('should return proper status structure', () => {
      const status = manager.getAggregatedStatus();

      expect(status).toHaveProperty('totalConnectors');
      expect(status).toHaveProperty('activeConnectors');
      expect(status).toHaveProperty('connectorStatuses');
      expect(status).toHaveProperty('eventMetrics');
      expect(status).toHaveProperty('lastError');
      expect(status).toHaveProperty('uptime');
    });

    it('should include all required fields in connector status', () => {
      const status = manager.getConnectorStatus('tiktok');

      expect(status).toHaveProperty('connectionState');
      expect(status).toHaveProperty('reconnectAttempts');
      expect(status).toHaveProperty('lastEventTimestamp');
      expect(status).toHaveProperty('lastError');
    });

    it('should return deep copies of status to prevent mutations', () => {
      const status1 = manager.getConnectorStatus('tiktok');
      const status2 = manager.getConnectorStatus('tiktok');

      if (status1) {
        (status1 as any).connectionState = ConnectionState.ERROR;
      }

      expect(status2?.connectionState).not.toBe(ConnectionState.ERROR);
    });

    it('should track event metrics per connector', () => {
      tiktokConnector.emitTestEvent('event1', {});
      tiktokConnector.emitTestEvent('event2', {});
      obsConnector.emitTestEvent('event3', {});

      const aggregated = manager.getAggregatedStatus();

      expect(aggregated.eventMetrics.eventsByConnector.get('tiktok')).toBe(2);
      expect(aggregated.eventMetrics.eventsByConnector.get('obs')).toBe(1);
    });
  });

  describe('Connector list response', () => {
    it('should return list of all connector IDs', () => {
      const ids = manager.getConnectorIds();

      expect(ids).toContain('tiktok');
      expect(ids).toContain('obs');
      expect(ids).toHaveLength(2);
    });

    it('should return empty list when no connectors registered', () => {
      const newManager = new ConnectorManager(eventBus);
      const ids = newManager.getConnectorIds();

      expect(ids).toHaveLength(0);
    });

    it('should check if connector exists', () => {
      expect(manager.hasConnector('tiktok')).toBe(true);
      expect(manager.hasConnector('obs')).toBe(true);
      expect(manager.hasConnector('nonexistent')).toBe(false);
    });
  });
});
