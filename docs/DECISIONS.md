# Keputusan Arsitektur

## Fondasi

- Fase 0 memakai Vite terpisah untuk dashboard dan overlay, serta Fastify untuk server.
- Server hanya melayani `/health` dan statis produksi; logika realtime dan database ditambahkan pada fase berikutnya.
- SQLite/Drizzle ditunda sampai Fase 1 sesuai urutan rancangan.
