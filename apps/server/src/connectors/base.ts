import type { LiveReason } from "@tikwiwid/shared"
import { EventEmitter } from 'events';

/**
 * Connection states for connector lifecycle management
 */
export enum ConnectionState {
  IDLE = 'idle',
  CONNECTING = 'connecting',
  CONNECTED = 'connected',
  DISCONNECTING = 'disconnecting',
  DISCONNECTED = 'disconnected',
  ERROR = 'error',
  RECONNECTING = 'reconnecting',
}

/**
 * Connector status snapshot
 */
export interface ConnectorStatus {
  reason?: LiveReason;
  connectionState: ConnectionState;
  reconnectAttempts: number;
  lastEventTimestamp: number | null;
  lastError: Error | null;
  uptime?: number;
}

/**
 * Connector configuration base interface
 */
export interface ConnectorConfig {
  enableAutoReconnect?: boolean;
  reconnectStrategy?: ReconnectStrategy;
  eventBufferSize?: number;
  debugLogging?: boolean;
}

/**
 * Reconnect strategy for exponential backoff
 */
export interface ReconnectStrategy {
  initialDelayMs: number;
  maxDelayMs: number;
  backoffMultiplier: number;
  maxAttempts: number | null; // null = infinite
}

/**
 * Normalized event structure for all connectors
 */
export interface ConnectorEvent<T = unknown> {
  type: string;
  timestamp: number;
  source: string;
  payload: T;
  metadata?: Record<string, unknown>;
}

/**
 * Base abstract class for all connector implementations
 */
export abstract class BaseConnector<
  TConfig extends ConnectorConfig = ConnectorConfig,
  TEvent extends ConnectorEvent = ConnectorEvent
> extends EventEmitter {
  protected config: TConfig;
  protected status: ConnectorStatus;
  protected reconnectTimer: NodeJS.Timeout | null = null;
  protected eventBuffer: TEvent[] = [];

  constructor(config: TConfig) {
    super();
    this.config = {
      enableAutoReconnect: true,
      reconnectStrategy: {
        initialDelayMs: 1000,
        maxDelayMs: 30000,
        backoffMultiplier: 2,
        maxAttempts: 10,
      },
      eventBufferSize: 100,
      debugLogging: false,
      ...config,
    };

    this.status = {
      connectionState: ConnectionState.IDLE,
      reconnectAttempts: 0,
      lastEventTimestamp: null,
      lastError: null,
    };
  }

  /**
   * Connect to the external service
   */
  abstract connect(): Promise<void>;

  /**
   * Disconnect from the external service
   */
  abstract disconnect(): Promise<void>;

  /**
   * Get current connector status
   */
  getStatus(): ConnectorStatus {
    return { ...this.status };
  }

  /**
   * Get buffered events
   */
  getBufferedEvents(): TEvent[] {
    return [...this.eventBuffer];
  }

  /**
   * Clear event buffer
   */
  clearEventBuffer(): void {
    this.eventBuffer = [];
  }

  /**
   * Protected: Update connection state
   */
  protected setConnectionState(state: ConnectionState): void {
    this.status.connectionState = state;
    this.emit('stateChange', state);
  }

  /**
   * Protected: Handle error state
   */
  protected setError(error: Error): void {
    this.status.lastError = error;
    this.setConnectionState(ConnectionState.ERROR);
    this.emit('error', error);

    if (this.config.debugLogging) {
      console.error(`[${this.getConnectorName()}] Error:`, error);
    }
  }

  /**
   * Protected: Emit and buffer event
   */
  protected emitEvent(event: TEvent): void {
    this.status.lastEventTimestamp = event.timestamp;

    // Buffer event
    if (this.eventBuffer.length >= (this.config.eventBufferSize || 100)) {
      this.eventBuffer.shift();
    }
    this.eventBuffer.push(event);

    // Emit event
    this.emit('event', event);
    this.emit(event.type, event);

    if (this.config.debugLogging) {
      console.log(`[${this.getConnectorName()}] Event:`, event);
    }
  }

  /**
   * Protected: Handle reconnection logic with exponential backoff
   */
  protected async scheduleReconnect(): Promise<void> {
    if (!this.config.enableAutoReconnect) {
      return;
    }

    const strategy = this.config.reconnectStrategy!;

    // Check max attempts
    if (
      strategy.maxAttempts !== null &&
      this.status.reconnectAttempts >= strategy.maxAttempts
    ) {
      this.setError(
        new Error(
          `Max reconnection attempts (${strategy.maxAttempts}) exceeded`
        )
      );
      return;
    }

    this.setConnectionState(ConnectionState.RECONNECTING);
    this.status.reconnectAttempts++;

    // Calculate backoff delay
    const delay = Math.min(
      strategy.initialDelayMs *
        Math.pow(strategy.backoffMultiplier, this.status.reconnectAttempts - 1),
      strategy.maxDelayMs
    );

    if (this.config.debugLogging) {
      console.log(
        `[${this.getConnectorName()}] Scheduling reconnect in ${delay}ms (attempt ${this.status.reconnectAttempts})`
      );
    }

    this.reconnectTimer = setTimeout(async () => {
      try {
        await this.connect();
        this.status.reconnectAttempts = 0;
      } catch (error) {
        this.setError(error instanceof Error ? error : new Error(String(error)));
        await this.scheduleReconnect();
      }
    }, delay);
  }

  /**
   * Protected: Clear reconnect timer
   */
  protected clearReconnectTimer(): void {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  /**
   * Get connector name for logging
   */
  abstract getConnectorName(): string;

  /**
   * Cleanup on destroy
   */
  destroy(): void {
    this.clearReconnectTimer();
    this.clearEventBuffer();
    this.removeAllListeners();
  }
}
