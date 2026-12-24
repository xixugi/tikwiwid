import { BaseConnector, ConnectionState, type ConnectorEvent, type ConnectorStatus } from './base';
import { TypedEventBus } from '../core/event-bus';
import { getLogger } from '../lib/logger';
import type { AppEvent } from '@tikwiwid/shared';

/**
 * Connector manager configuration
 */
export interface ConnectorManagerConfig {
  enableAutoReconnect?: boolean;
  eventAggregationBufferSize?: number;
  forwardEvents?: boolean;
  debugLogging?: boolean;
}

/**
 * Unified status across all connectors
 */
export interface AggregatedConnectorStatus {
  totalConnectors: number;
  activeConnectors: number;
  connectorStatuses: Map<string, ConnectorStatus>;
  eventMetrics: {
    totalEventsEmitted: number;
    lastEventTimestamp: number | null;
    eventsByConnector: Map<string, number>;
  };
  lastError: Error | null;
  uptime: number; // milliseconds
}

/**
 * ConnectorManager manages the lifecycle and coordination of all connectors
 * - Initialize and start connectors on server startup
 * - Graceful shutdown of all connectors
 * - Aggregate status across all connectors
 * - Bridge connector events to the main event bus
 */
export class ConnectorManager {
  private connectors: Map<string, BaseConnector> = new Map();
  private eventBus: TypedEventBus;
  private config: ConnectorManagerConfig;
  private logger: ReturnType<typeof getLogger> | null = null;
  private startTime: number = Date.now();
  private eventMetrics = {
    totalEventsEmitted: 0,
    lastEventTimestamp: null as number | null,
    eventsByConnector: new Map<string, number>(),
  };

  constructor(eventBus: TypedEventBus, config: ConnectorManagerConfig = {}) {
    this.eventBus = eventBus;
    this.config = {
      enableAutoReconnect: true,
      eventAggregationBufferSize: 1000,
      debugLogging: false,
      ...config,
    };

    // Try to get logger, but don't fail if not available
    try {
      this.logger = getLogger();
    } catch {
      // Logger not initialized yet, will be available after app startup
      this.logger = null;
    }
  }

  /**
   * Register a connector with the manager
   */
  registerConnector(connectorId: string, connector: BaseConnector): void {
    if (this.connectors.has(connectorId)) {
      this.logWarn(`Connector ${connectorId} already registered, replacing`);
    }

    this.connectors.set(connectorId, connector);
    this.attachConnectorListeners(connectorId, connector);
    this.logInfo(`Connector registered: ${connectorId}`);
  }

  /**
   * Attach event listeners to a connector for aggregation
   */
  private attachConnectorListeners(connectorId: string, connector: BaseConnector): void {
    // Listen for all connector events
    if (this.config.forwardEvents !== false) {
      connector.on('event', (event: ConnectorEvent) => {
        this.handleConnectorEvent(connectorId, event);
      });
    }

    // Listen for connection state changes
    connector.on('stateChange', (state: ConnectionState) => {
      this.logInfo(`Connector ${connectorId} state changed to: ${state}`);
    });

    // Listen for errors
    connector.on('error', () => {
      this.logWarn(`Connector ${connectorId} error`);
    });
  }

  async publishStoredEvent(event: AppEvent): Promise<void> {
    this.eventMetrics.totalEventsEmitted++;
    this.eventMetrics.lastEventTimestamp = event.timestamp;
    const counts = this.eventMetrics.eventsByConnector;
    counts.set(event.source, (counts.get(event.source) || 0) + 1);
    await this.eventBus.publish(event);
  }

  /**
   * Handle connector event and bridge to event bus
   */
  private async handleConnectorEvent(connectorId: string, event: ConnectorEvent): Promise<void> {
    try {
      // Update metrics
      this.eventMetrics.totalEventsEmitted++;
      this.eventMetrics.lastEventTimestamp = event.timestamp;
      this.eventMetrics.eventsByConnector.set(
        connectorId,
        (this.eventMetrics.eventsByConnector.get(connectorId) || 0) + 1
      );

      // Convert connector event to app event
      // Map source to valid AppEvent sources
      const sourceMap: Record<string, AppEvent['source']> = {
        'tiktok': 'tiktok',
        'saweria': 'saweria',
        'trakteer': 'trakteer',
        'sociabuzz': 'sociabuzz',
        'webhook': 'webhook',
        'simulator': 'simulator',
      };
      
      // OBS events should not reach here - they're control events, not app events
      // If they do, treat them as webhook events
      const mappedSource = (sourceMap[event.source] || 'webhook') as AppEvent['source'];

      const appEvent: AppEvent = {
        id: `${connectorId}-${Date.now()}-${Math.random().toString(36).substring(7)}`,
        source: mappedSource,
        type: event.type as any,
        timestamp: event.timestamp,
        message: JSON.stringify(event.payload),
      };

      // Publish to event bus
      await this.eventBus.publish(appEvent);

      this.logDebug(`Event aggregated from ${connectorId}: ${event.type}`);
    } catch (error) {
      this.logError(
        `Failed to aggregate event from ${connectorId}`,
        error instanceof Error ? error : new Error(String(error))
      );
    }
  }

  /**
   * Initialize all registered connectors
   */
  async initialize(): Promise<void> {
    this.logInfo(`Initializing ${this.connectors.size} connectors...`);

    const promises = Array.from(this.connectors.entries()).map(async ([connectorId, connector]) => {
      try {
        await connector.connect();
        this.logInfo(`Connector initialized: ${connectorId}`);
      } catch (error) {
        this.logError(
          `Failed to initialize connector ${connectorId}`,
          error instanceof Error ? error : new Error(String(error))
        );
      }
    });

    await Promise.all(promises);
    this.logInfo('Connector initialization complete');
  }

  async release(id: string): Promise<void> {
    const connector = this.connectors.get(id);
    if (!connector) return;
    await connector.disconnect();
    if (connector.getStatus().connectionState === ConnectionState.ERROR) {
      throw new Error('Disconnect failed');
    }
    this.connectors.delete(id);
    connector.destroy();
  }

  async shutdown(): Promise<void> {
    this.logInfo(`Shutting down ${this.connectors.size} connectors...`);

    const promises = Array.from(this.connectors.entries()).map(async ([connectorId, connector]) => {
      try {
        await connector.disconnect();
        connector.destroy();
        this.logInfo(`Connector shutdown: ${connectorId}`);
      } catch (error) {
        this.logError(
          `Error shutting down connector ${connectorId}`,
          error instanceof Error ? error : new Error(String(error))
        );
      }
    });

    await Promise.all(promises);
    this.connectors.clear();
    this.logInfo('All connectors shutdown complete');
  }

  /**
   * Get status of a specific connector
   */
  getConnector(id: string) {
    return this.connectors.get(id);
  }

  getConnectorStatus(connectorId: string): ConnectorStatus | null {
    const connector = this.connectors.get(connectorId);
    return connector ? connector.getStatus() : null;
  }

  /**
   * Get aggregated status across all connectors
   */
  getAggregatedStatus(): AggregatedConnectorStatus {
    const connectorStatuses = new Map<string, ConnectorStatus>();
    let activeConnectors = 0;

    for (const [id, connector] of this.connectors.entries()) {
      const status = connector.getStatus();
      connectorStatuses.set(id, status);

      if (status.connectionState === ConnectionState.CONNECTED) {
        activeConnectors++;
      }
    }

    return {
      totalConnectors: this.connectors.size,
      activeConnectors,
      connectorStatuses,
      eventMetrics: {
        totalEventsEmitted: this.eventMetrics.totalEventsEmitted,
        lastEventTimestamp: this.eventMetrics.lastEventTimestamp,
        eventsByConnector: new Map(this.eventMetrics.eventsByConnector),
      },
      lastError: null,
      uptime: Date.now() - this.startTime,
    };
  }

  /**
   * Manually trigger reconnection for a specific connector
   */
  async reconnect(connectorId: string): Promise<void> {
    const connector = this.connectors.get(connectorId);
    if (!connector) {
      throw new Error(`Connector ${connectorId} not found`);
    }

    try {
      this.logInfo(`Manually triggering reconnect for ${connectorId}`);
      await connector.disconnect();
      await new Promise((resolve) => setTimeout(resolve, 1000)); // Brief delay
      await connector.connect();
      this.logInfo(`Successfully reconnected ${connectorId}`);
    } catch (error) {
      this.logError(
        `Failed to reconnect ${connectorId}`,
        error instanceof Error ? error : new Error(String(error))
      );
      throw error;
    }
  }

  /**
   * Get list of all registered connector IDs
   */
  getConnectorIds(): string[] {
    return Array.from(this.connectors.keys());
  }

  /**
   * Check if a connector is registered
   */
  hasConnector(connectorId: string): boolean {
    return this.connectors.has(connectorId);
  }

  /**
   * Logging utilities
   */
  private logInfo(message: string): void {
    if (this.logger) {
      this.logger.info(message, { component: 'ConnectorManager' });
    } else {
      console.log(`[ConnectorManager] ${message}`);
    }
  }

  private logWarn(message: string): void {
    if (this.logger) {
      this.logger.warn(message, { component: 'ConnectorManager' });
    } else {
      console.warn(`[ConnectorManager] ${message}`);
    }
  }

  private logError(message: string, error: Error): void {
    if (this.logger) {
      this.logger.error(message, error, { component: 'ConnectorManager' });
    } else {
      console.error(`[ConnectorManager] ${message}`, error);
    }
  }

  private logDebug(message: string): void {
    if (this.config.debugLogging) {
      if (this.logger) {
        this.logger.debug(message, { component: 'ConnectorManager' });
      } else {
        console.debug(`[ConnectorManager] ${message}`);
      }
    }
  }
}
