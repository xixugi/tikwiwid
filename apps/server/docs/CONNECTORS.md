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

Phase 02 memakai `tiktok-live-connector` 0.9.30 yang terpasang di server.
Jalankan `bun install` di tujuan deployment karena SDK dan schema protobuf
dimuat dari dependensi runtime. Buka Koneksi, simpan username publik lalu tekan
Hubungkan. Konfigurasi awal dapat memakai TIKTOK_USERNAME. Koneksi pertama
dijalankan manual. Tidak diperlukan password, cookie atau session TikTok.

| Input SDK | AppEvent | Aturan |
| --- | --- | --- |
| chat | chat | Pesan tidak kosong, identitas pengguna dan msgId wajib |
| gift | gift | repeatCount sebagai jumlah, diamondCount sebagai nilai per unit |
| roomUser | viewer_count | Simpan perubahan viewerCount termasuk nol |

Khusus giftType 1, hanya repeatEnd bernilai true yang diproses. Indeks unik
SQLite pada source dan service_transaction_id menyaring replay berdasarkan
ruang, jenis dan msgId. Kombo dengan groupId memakai ruang, pengguna, giftId
dan groupId. Snapshot jumlah penonton tidak memiliki msgId. Nilai terakhir
disimpan di memori sehingga snapshot pertama setelah restart dapat tercatat lagi.

GET /api/connectors/tiktok/status mengembalikan connectionState dan reason
bila ada. Offline bersifat indikatif berdasarkan pesan SDK. Setelah putus
mendadak, konektor mencoba lagi setelah 5, 10 dan 20 detik. Batalkan dari
dashboard untuk menghentikannya. LIVE berakhir menghentikan retry otomatis.
Riwayat awal SDK dinonaktifkan. Pesan yang terlewat saat jaringan putus
tidak dijamin pulih.

Uji lokal menggunakan fixture protobuf SDK, koneksi simulasi dan dua klien
WebSocket loopback. Akun TikTok LIVE nyata belum diuji. Dukungan join, like,
follow, share dan subscribe belum diverifikasi. Provider dapat mengubah
format atau menolak koneksi publik.

---

### 2. OBS Studio Connector

Gunakan server obs-websocket v5. Di halaman **Koneksi**, simpan host,
port dan kata sandi OBS, lalu tekan **Hubungkan**. Default lokal adalah
127.0.0.1 atau localhost dengan port 4455. Jika koneksi putus gunakan
**Hubungkan ulang**. Default lingkungan server memakai OBS_WS_HOST,
OBS_WS_PORT dan OBS_WS_PASSWORD.

Tetapkan API_KEY acak di lingkungan backend sebelum startup. Simpan di luar
repo. Kunci ini terpisah dari kata sandi OBS. Ketika OBS terhubung, masukkan
API_KEY pada panel **Kontrol OBS**. Tombol **Kunci** atau berpindah halaman
menghapus kunci dari state panel. Jangan mengekspos API pengelolaan ke publik.
Autentikasi berikut khusus untuk daftar dan perintah OBS. Status dan koneksi
Phase 01 tetap lokal tanpa autentikasi API_KEY.

Pilih scene untuk menjelajahi sumber. **Tayangkan** mengubah scene program.
**Perbarui daftar** membaca perubahan yang dilakukan langsung di OBS.
Perubahan filter dan teks memengaruhi semua scene yang memakai input tersebut.
Kontrol teks tersedia untuk input GDI+ dan FreeType 2. Item di dalam grup
tidak diuraikan. Periksa pemetaan hotkey sebelum konfirmasi karena pintasan
bisa mengubah siaran atau rekaman. Tidak ada perintah langsung start/stop.

| Endpoint | Fungsi |
| --- | --- |
| GET /api/obs/status | Status, versi, scene program dan controlsConfigured |
| GET /api/obs/scenes | Daftar scene dan activeScene |
| GET /api/obs/sources?sceneName=Studio | Item, ID, visibilitas dan dukungan teks |
| GET /api/obs/filters?sourceName=Judul | Nama dan status filter |
| GET /api/obs/hotkeys | Daftar nama hotkey |
| POST /api/obs/action | Satu aksi JSON sesuai tabel di bawah |

Selain status, sertakan header `Authorization: Bearer <API_KEY>`.
Gunakan Content-Type application/json untuk aksi. Target item terdiri dari
sceneName, sceneItemId dan sourceName yang sama dengan hasil GET sources.

| type | Field tambahan |
| --- | --- |
| switchScene | sceneName |
| setSourceVisibility | target item, visible boolean |
| setFilterEnabled | target item, filterName, enabled boolean |
| setText | target item, text hingga 4096 karakter |
| triggerHotkey | hotkeyName, confirmed bernilai true setelah persetujuan |

HTTP 400 menunjukkan input tidak valid, 401 menunjukkan kunci salah, dan
409 menunjukkan target berubah atau aksi lain sedang berjalan. HTTP 503
menunjukkan server belum memiliki API_KEY atau OBS terputus. Periksa kode
respons untuk membedakannya. HTTP 502 menunjukkan kegagalan RPC.
HTTP 504 berarti batas lima detik per RPC terlampaui. Periksa kondisi OBS
sebelum mengulang karena perintah yang sudah dikirim mungkin tetap berlaku.

Pengujian memakai server simulasi WebSocket JSON di loopback. Uji ulang pada
OBS Studio nyata saat tidak sedang siaran sebelum digunakan untuk produksi.

---

### 3. Donation Adapters (Webhooks)

See [Donation setup and signature formats](DONATIONS.md) for the current
POST /webhooks/donations/:provider contract, relay compatibility, token
configuration, transaction deduplication and tunnel rules. Provider updates
require a live integration check. SociaBuzz remains an experimental relay.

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
OBS_WS_HOST=127.0.0.1
OBS_WS_PORT=4455
OBS_WS_PASSWORD=your_password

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
# Tekan Putuskan pada Koneksi untuk menghentikan TikTok.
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
4. Check the retry status in the Connections panel.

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
   - `OBS_WS_HOST`: Should be `127.0.0.1` for local
   - `OBS_WS_PORT`: Default is `4455` (verify in OBS)
   - `OBS_WS_PASSWORD`: Must match OBS WebSocket password
3. Check firewall rules
4. Verify OBS WebSocket plugin is enabled

**Issue**: Events not flowing

**Solutions**:
1. Check OBS connection: `GET /api/connectors/obs/status`
2. Verify WebSocket connection in OBS logs
3. Check event types in payload
4. Enable debug logging

### Donation Webhooks

Check the HTTP result and last accepted donation time in Koneksi.
See [webhook troubleshooting](DONATIONS.md#uji-pengirim-generik).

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
