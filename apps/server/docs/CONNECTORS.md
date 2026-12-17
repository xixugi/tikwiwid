# Tikwiwid Connectors System

Comprehensive documentation for the Tikwiwid connector system including architecture, integration, configuration, and troubleshooting.

---

## Table of Contents

1. [Architecture Overview](#architecture-overview)
2. [Connector Types](#connector-types)
3. [How to Add New Connectors](#how-to-add-new-connectors)
4. [Configuration](#configuration)
5. [API Endpoints](#api-endpoints)
6. [Troubleshooting Guide](#troubleshooting-guide)

---

## Architecture Overview

### System Design

The Tikwiwid connector system provides a unified interface for integrating multiple external data sources:

```
┌─────────────────────────────────────────────┐
│          External Data Sources              │
├─────────────────────────────────────────────┤
│  TikTok LIVE  │  OBS Studio  │  Webhooks   │
└────────┬──────────────┬──────────────┬──────┘
         │              │              │
         ▼              ▼              ▼
┌─────────────────────────────────────────────┐
│          Connector Adapters                 │
├─────────────────────────────────────────────┤
│ TikTokConnector │ OBSConnector │ Webhook... │
└────────┬──────────────┬──────────────┬──────┘
         │              │              │
         └──────────┬───┴──────────┬───┘
                    ▼              ▼
         ┌────────────────────────────┐
         │   ConnectorManager         │
         ├────────────────────────────┤
         │ • Lifecycle Management    │
         │ • Event Aggregation       │
         │ • Status Monitoring       │
         └────────────┬───────────────┘
                      ▼
         ┌────────────────────────────┐
         │      Event Bus             │
         ├────────────────────────────┤
         │ → Dashboard WebSocket      │
         │ → Overlay WebSocket        │
         │ → Database Logging         │
         └────────────────────────────┘
```

### Core Concepts

**Connector**: An adapter that bridges an external data source to the event bus

**Adapter**: Implementation class extending `BaseConnector`

**Manager**: Orchestrates all connectors with unified lifecycle management

**Event Bus**: Central routing point for all events across the system

**Status**: Current state of a connector (connected, disconnected, reconnecting)

---

## Connector Types

### 1. TikTok LIVE Connector

**Type**: Real-time WebSocket connection  
**Source**: TikTok LIVE streaming platform  
**Events**: Viewer counts, chat messages, gifts

**Implementation**: `src/connectors/adapters/tiktok.ts`

**Configuration**:
```bash
TIKTOK_ENABLED=true
TIKTOK_USERNAME=your_tiktok_handle
```

**Events Emitted**:
```typescript
{
  id: string;
  source: "tiktok";
  type: "viewer" | "chat" | "gift" | "connected" | "disconnected";
  timestamp: number;
  // Type-specific payload
}
```

**Reliability**: Auto-reconnection with exponential backoff (1s → 30s)

---

### 2. OBS Studio Connector

**Type**: Persistent WebSocket connection  
**Source**: OBS Studio (local broadcast application)  
**Events**: Scene changes, source updates, recording state, stream status

**Implementation**: `src/connectors/adapters/obs.ts`

**Configuration**:
```bash
OBS_ENABLED=true
OBS_HOST=127.0.0.1
OBS_PORT=4455
OBS_PASSWORD=secure_password
```

**Events Emitted**:
```typescript
{
  id: string;
  source: "obs";
  type: "scene_changed" | "source_updated" | "recording" | "stream_status" | "connected" | "disconnected";
  timestamp: number;
  // Type-specific payload
}
```

**Reliability**: Auto-reconnection with exponential backoff

---

### 3. Donation Adapters (Webhooks)

**Type**: HTTP POST webhooks  
**Sources**: Saweria, Trakteer, Sociabuzz  
**Events**: Donation received with donor info and message

#### 3.1 Saweria Adapter

**Implementation**: `src/connectors/adapters/saweria.ts`

**Configuration**:
```bash
DONATION_SAWERIA_ENABLED=true
```

**Webhook Setup**:
1. Go to Saweria Dashboard
2. Settings → Webhooks
3. URL: `http://your-server:3000/api/webhooks/saweria`
4. Method: POST

**Webhook Validation**: Signature verification using MD5 hash

#### 3.2 Trakteer Adapter

**Implementation**: `src/connectors/adapters/trakteer.ts`

**Configuration**:
```bash
DONATION_TRAKTEER_ENABLED=true
```

**Webhook Setup**:
1. Go to Trakteer Dashboard
2. Settings → Webhooks
3. URL: `http://your-server:3000/api/webhooks/trakteer`
4. Method: POST

**Webhook Validation**: Signature verification

#### 3.3 Sociabuzz Adapter

**Implementation**: `src/connectors/adapters/sociabuzz.ts`

**Configuration**:
```bash
DONATION_SOCIABUZZ_ENABLED=true
```

**Webhook Setup**:
1. Go to Sociabuzz Creator Dashboard
2. Settings → Webhooks
3. URL: `http://your-server:3000/api/webhooks/sociabuzz`
4. Method: POST

**Webhook Validation**: Signature verification

#### Unified Donation Schema

All donation adapters normalize to:

```typescript
{
  id: string;
  source: "saweria" | "trakteer" | "sociabuzz";
  type: "donation";
  timestamp: number;
  amount: number;           // In original currency
  currency: string;         // e.g., "IDR", "USD"
  donor: string;           // Donor username/name
  message?: string;        // Donation message if provided
  platform_id: string;     // Platform transaction ID
}
```

---

## How to Add New Connectors

### Step 1: Create Adapter Class

Create new file `src/connectors/adapters/yourconnector.ts`:

```typescript
import { BaseConnector, ConnectorStatus } from "../base";
import { eventBus } from "../../event-bus"; // or appropriate bus

export class YourConnector extends BaseConnector {
  private connection?: any;
  
  constructor() {
    super("yourconnector", "Your Connector Name");
  }

  async start(): Promise<void> {
    // Initialize connection
    this.connection = await this.initializeConnection();
    this.emitStatus("connected");
  }

  async stop(): Promise<void> {
    // Cleanup connection
    if (this.connection) {
      await this.connection.close();
    }
    this.emitStatus("disconnected");
  }

  async reconnect(): Promise<void> {
    await this.stop();
    await this.start();
  }

  private async initializeConnection() {
    // Your connection logic
  }

  // Handle incoming events and emit via event bus
  private handleEvent(rawEvent: any) {
    const event = {
      id: generateId(),
      source: this.type,
      type: rawEvent.type,
      timestamp: Date.now(),
      // ... payload
    };
    
    this.incrementMetric("eventsEmitted");
    // Emit to event bus or via parent mechanism
  }
}
```

### Step 2: Extend BaseConnector Interface

Ensure your connector properly implements:

```typescript
abstract start(): Promise<void>;
abstract stop(): Promise<void>;
abstract reconnect(): Promise<void>;
getStatus(): ConnectorStatus;
getMetrics(): ConnectorMetrics;
```

### Step 3: Register with Manager

Update `src/connectors/manager.ts`:

```typescript
import { YourConnector } from "./adapters/yourconnector";

// In manager initialization
const yourConnector = new YourConnector();
this.connectors.set("yourconnector", yourConnector);
```

### Step 4: Add Configuration

Update `src/lib/config.ts`:

```typescript
const featureSchema = z.object({
  yourconnector: z.object({
    enabled: z.boolean().default(false),
    // Your connector-specific config
  }),
});
```

### Step 5: Create Tests

Create `src/__tests__/connectors/yourconnector.test.ts`:

```typescript
import { describe, it, expect } from "vitest";
import { YourConnector } from "../src/connectors/adapters/yourconnector";

describe("Your Connector", () => {
  it("should initialize", async () => {
    const connector = new YourConnector();
    await connector.start();
    expect(connector.getStatus().isConnected).toBe(true);
    await connector.stop();
  });

  // Add more tests...
});
```

### Step 6: Document

Add to relevant documentation:
- Configuration options
- Event types emitted
- Setup instructions
- Troubleshooting steps

---

## Configuration

### Environment Variables

```bash
# Server
PORT=3000
HOST=127.0.0.1
LOG_LEVEL=info
NODE_ENV=development

# Database
DATABASE_URL=sqlite:./data/tikwiwid.db

# Features
TIKTOK_ENABLED=true
TIKTOK_USERNAME=your_username

OBS_ENABLED=true
OBS_HOST=127.0.0.1
OBS_PORT=4455
OBS_PASSWORD=your_password

DONATION_SAWERIA_ENABLED=true
DONATION_TRAKTEER_ENABLED=true
DONATION_SOCIABUZZ_ENABLED=true
```

### Runtime Configuration

Access configuration in code:

```typescript
import { getConfig } from "../lib/config";

const config = getConfig();

// Check if connector enabled
if (config.features.tiktok.enabled) {
  // TikTok connector runs
}

// Access connector config
const obsConfig = config.features.obs;
// { host, port, password, enabled }
```

### Feature Flags

Control connector behavior without code changes:

```typescript
// In .env
TIKTOK_ENABLED=false    # Disable TikTok temporarily
OBS_ENABLED=true        # Enable OBS
```

---

## API Endpoints

### List All Connectors

**Endpoint**: `GET /api/connectors`

**Response**:
```json
{
  "data": [
    {
      "type": "tiktok",
      "name": "TikTok LIVE",
      "status": "connected",
      "isConnected": true,
      "lastConnected": "2024-12-17T10:30:00Z",
      "metrics": {
        "eventsEmitted": 1250,
        "lastEvent": "2024-12-17T10:35:00Z"
      }
    },
    {
      "type": "obs",
      "name": "OBS Studio",
      "status": "connected",
      "isConnected": true,
      "lastConnected": "2024-12-17T10:25:00Z",
      "metrics": {
        "eventsEmitted": 350,
        "lastEvent": "2024-12-17T10:34:50Z"
      }
    }
  ],
  "total": 2
}
```

### Get Connector Status

**Endpoint**: `GET /api/connectors/:type/status`

**Example**: `GET /api/connectors/tiktok/status`

**Response**:
```json
{
  "type": "tiktok",
  "name": "TikTok LIVE",
  "status": "connected",
  "isConnected": true,
  "config": {
    "enabled": true,
    "username": "your_username"
  },
  "metrics": {
    "eventsEmitted": 1250,
    "connectionAttempts": 1,
    "lastEvent": "2024-12-17T10:35:00Z"
  },
  "lastConnected": "2024-12-17T10:30:00Z",
  "uptime": 300000
}
```

### Manual Reconnection

**Endpoint**: `POST /api/connectors/:type/reconnect`

**Example**: `POST /api/connectors/tiktok/reconnect`

**Response**:
```json
{
  "success": true,
  "message": "Connector reconnection triggered",
  "timestamp": "2024-12-17T10:35:00Z",
  "type": "tiktok"
}
```

---

## Troubleshooting Guide

### TikTok LIVE Connector

**Issue**: Connector keeps disconnecting

**Solutions**:
1. Check username in configuration: `TIKTOK_USERNAME`
2. Verify network connectivity
3. Check logs for error messages: `LOG_LEVEL=debug`
4. Increase backoff timeout in `src/connectors/base.ts`

**Issue**: Not receiving events

**Solutions**:
1. Check connector status: `GET /api/connectors/tiktok/status`
2. Verify TikTok LIVE is active on target channel
3. Check WebSocket connectivity
4. Enable debug logging

### OBS Studio Connector

**Issue**: Cannot connect to OBS

**Solutions**:
1. Verify OBS WebSocket server is running
2. Check configuration:
   - `OBS_HOST`: Should be `127.0.0.1` for local
   - `OBS_PORT`: Default is `4455` (verify in OBS)
   - `OBS_PASSWORD`: Must match OBS WebSocket password
3. Check firewall rules
4. Verify OBS WebSocket plugin is enabled

**Issue**: Events not flowing

**Solutions**:
1. Check OBS connection: `GET /api/connectors/obs/status`
2. Verify WebSocket connection in OBS logs
3. Check event types in payload
4. Enable debug logging

### Donation Webhooks

**Issue**: Webhooks not received

**Solutions**:
1. Verify webhook URL is correct
2. Check firewall/port forwarding
3. Verify signature validation is correct
4. Check donation platform webhook settings
5. Test with cURL:
   ```bash
   curl -X POST http://localhost:3000/api/webhooks/saweria \
     -H "Content-Type: application/json" \
     -d '{"amount": 10000, "donor": "test"}'
   ```

**Issue**: Invalid signature errors

**Solutions**:
1. Verify webhook secret is correct
2. Check timestamp validation (within 5 minutes)
3. Verify payload hasn't been modified
4. Check signature calculation in adapter code

### General Issues

**Issue**: "Logger not initialized"

**Solution**: Ensure `initializeLogger()` is called in `src/index.ts`

**Issue**: Database errors

**Solution**: Check `DATABASE_URL` and ensure database file exists

**Issue**: WebSocket clients not receiving events

**Solutions**:
1. Check event bus connection
2. Verify WebSocket channel subscriptions
3. Check event filtering in dashboard/overlay handlers
4. Enable event logging

### Debug Mode

Enable debug logging:

```bash
LOG_LEVEL=debug bun dev
```

Check logs for:
- Connection attempts
- Event emission
- Error details
- Status changes

### Common Error Messages

**"Cannot find module 'tiktok-live-connector'"**
- Run: `bun install`

**"OBS WebSocket connection failed"**
- Check OBS IP/port configuration
- Verify OBS WebSocket server is running

**"Invalid donation signature"**
- Check webhook secret in platform settings
- Verify signature calculation in adapter

**"Connector already running"**
- Stop the connector first: `POST /api/connectors/:type/reconnect`

---

## Best Practices

### For Developers

1. **Always implement error handling** in adapters
2. **Use base class methods** for status and metrics
3. **Emit events consistently** with proper schema
4. **Handle reconnection gracefully** with exponential backoff
5. **Log important events** for debugging
6. **Write unit tests** for new connectors
7. **Document configuration** and setup steps

### For Operators

1. **Monitor connector status** via API endpoints
2. **Check logs regularly** for connection issues
3. **Test webhooks** before going live
4. **Secure webhook endpoints** with proper validation
5. **Use feature flags** to safely enable/disable
6. **Monitor resource usage** for each connector
7. **Keep configuration synchronized** across deployments

### For Security

1. **Never log sensitive data** (passwords, tokens)
2. **Validate webhook signatures** always
3. **Use HTTPS** for webhook endpoints in production
4. **Rotate webhook secrets** periodically
5. **Implement rate limiting** for webhooks
6. **Monitor for abuse** in donation events

---

## Related Documentation

- **[DATABASE_MIGRATIONS.md](./DATABASE_MIGRATIONS.md)** - Database schema
- **[../plans/PHASE2_SUMMARY.md](../plans/PHASE2_SUMMARY.md)** - Phase 2 overview
- **[../plans/TECHNICAL_DECISIONS.md](../plans/TECHNICAL_DECISIONS.md)** - Architecture decisions

---

**Last Updated**: 17 Desember 2024  
**Version**: 1.0  
**Status**: Production Ready
