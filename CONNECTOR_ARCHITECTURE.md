# Connector Architecture Foundation - Phase 2

## Overview
Created the foundational connector architecture for Phase 2, enabling standardized integration with external services (TikTok LIVE, OBS Studio, YouTube, etc.).

## Directory Structure

```
apps/server/src/connectors/
├── base.ts              # Base connector class and interfaces
├── base/                # Base utilities (future)
├── adapters/            # Adapter implementations (TikTok, OBS, YouTube, etc.)
└── index.ts             # Module exports

apps/server/src/__tests__/connectors/
├── base.test.ts        # Base connector tests
└── [adapter tests]      # Individual adapter test files
```

## Core Components

### BaseConnector Abstract Class
- **Lifecycle Management**: `connect()`, `disconnect()`, `getStatus()`
- **Event System**: EventEmitter-based with normalized event structure
- **Auto-Reconnection**: Exponential backoff strategy with configurable limits
- **Event Buffering**: Configurable buffer for event history
- **Error Handling**: Centralized error management with state tracking

### Interfaces

#### ConnectorStatus
Provides real-time status snapshot:
- `connectionState`: Current connection state (enum)
- `reconnectAttempts`: Number of reconnection attempts
- `lastEventTimestamp`: Timestamp of last received event
- `lastError`: Last error encountered
- `uptime`: Optional uptime duration

#### ConnectorConfig
Configuration for connector instances:
- `enableAutoReconnect`: Enable automatic reconnection (default: true)
- `reconnectStrategy`: Exponential backoff configuration
- `eventBufferSize`: Maximum buffered events (default: 100)
- `debugLogging`: Enable debug logging

#### ReconnectStrategy
Exponential backoff configuration:
- `initialDelayMs`: Starting delay (1s)
- `maxDelayMs`: Maximum delay (30s)
- `backoffMultiplier`: Multiplier per attempt (2x)
- `maxAttempts`: Max attempts (10, null = infinite)

#### ConnectorEvent<T>
Normalized event structure:
- `type`: Event type identifier
- `timestamp`: Event creation time
- `source`: Connector source name
- `payload`: Event-specific data (generic)
- `metadata`: Optional additional context

#### ConnectionState (Enum)
- `IDLE`: Not connected
- `CONNECTING`: Connection in progress
- `CONNECTED`: Successfully connected
- `DISCONNECTING`: Disconnection in progress
- `DISCONNECTED`: Disconnected
- `ERROR`: Error state
- `RECONNECTING`: Attempting to reconnect

## Dependencies Added

```json
{
  "tiktok-live-connector": "^0.9.3",   // TikTok LIVE integration
  "obs-websocket-js": "^5.0.1"         // OBS Studio control via WebSocket
}
```

## Implementation Pattern

### Creating a New Adapter
```typescript
import { BaseConnector, ConnectorConfig, ConnectorEvent, ConnectionState } from '../base';

export interface TikTokConfig extends ConnectorConfig {
  uniqueId: string;  // TikTok username
}

export class TikTokConnector extends BaseConnector<TikTokConfig> {
  async connect(): Promise<void> {
    this.setConnectionState(ConnectionState.CONNECTING);
    try {
      // Connection logic
      this.setConnectionState(ConnectionState.CONNECTED);
    } catch (error) {
      this.setError(error as Error);
      await this.scheduleReconnect();
    }
  }

  async disconnect(): Promise<void> {
    this.setConnectionState(ConnectionState.DISCONNECTING);
    this.clearReconnectTimer();
    // Cleanup logic
    this.setConnectionState(ConnectionState.DISCONNECTED);
  }

  getConnectorName(): string {
    return 'TikTokConnector';
  }
}
```

## Testing
All base connector functionality is covered by test suite with 6 passing tests:
- Initialization validation
- State changes
- Event buffering
- Error handling
- Resource cleanup

## Next Steps
1. Implement TikTok LIVE adapter
2. Implement OBS Studio adapter
3. Implement YouTube adapter
4. Add connector manager/registry for managing multiple instances
5. Add health checks and monitoring
