# Tikwiwid — Stream Toolkit

Toolkit lokal untuk mengelola event live, widget OBS, rule, soundboard, dan donasi.

## Persiapan

```bash
bun install
cp .env.example .env
bun dev
```

- Dashboard: `http://127.0.0.1:5173`
- Overlay: `http://127.0.0.1:5174/overlay`
- Server: `http://127.0.0.1:3000`
- Health check: `http://127.0.0.1:3000/health`

## Fase 1 — event realtime

- Publish event:
  `POST http://127.0.0.1:3000/api/events/publish`
- Riwayat event:
  `GET http://127.0.0.1:3000/api/events?limit=50`
- Dashboard WS:
  `ws://127.0.0.1:3000/ws?channel=dashboard`
- Overlay WS:
  `ws://127.0.0.1:3000/ws?channel=overlay&token=<overlay_token>`

Payload event chat contoh:

```json
{
  "id": "uuid-valid",
  "source": "simulator",
  "type": "chat",
  "timestamp": 1700000000000,
  "message": "Halo"
}
```
