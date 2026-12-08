# Arsitektur

Workspace menggunakan Bun dan memisahkan empat unit:

- `apps/web`: dashboard Vite/React.
- `apps/overlay`: entry ringan untuk Browser Source OBS.
- `apps/server`: API Fastify, event bus, konektor, dan aksi.
- `packages/shared`: skema serta tipe bersama.
