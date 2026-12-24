# Arsitektur

Workspace menggunakan Bun dan memisahkan empat unit:

- `apps/web`: dashboard Vite/React.
- `apps/overlay`: entry ringan untuk Browser Source OBS.
- `apps/server`: API Fastify, event bus, konektor, dan aksi.
- `packages/shared`: skema serta tipe bersama.

## Alur event

Connector TikTok dan Simulator menghasilkan `AppEvent` tervalidasi. Satu fungsi
`ingestEvent` menyimpan event ke SQLite sebelum menerbitkannya ke event bus.
Event bus membroadcast ke kanal dashboard dan overlay melalui WebSocket hub.

## TikTok

`TikTokLiveSource` adalah adapter tipis untuk `tiktok-live-connector`.
`TikTokConnectionService` memegang intent connect pengguna, status, dan retry.
Payload package tidak keluar dari adapter; normalizer mengubah payload menjadi
kontrak event bersama.

Simulator memanggil endpoint server dengan source `simulator`, sehingga feed
frontend tidak memiliki jalur khusus yang melewati persistence atau event bus.
