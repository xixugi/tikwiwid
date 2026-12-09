# Database Migrations - Tikwiwid Backend

## Overview
Tikwiwid menggunakan **Drizzle ORM** dengan **Drizzle Kit** untuk database migrations. Sistem ini memungkinkan:
- Type-safe database schema management
- Version-controlled migrations
- Safe schema changes dengan rollback capability
- Auto-generated migration files

## Database Schema

### Current Tables

#### 1. `settings` - Application settings
- `key` (TEXT, PRIMARY KEY) - Setting key
- `value` (TEXT, NOT NULL) - Setting value
- `updated_at` (TIMESTAMP) - Last updated timestamp
- `created_at` (TIMESTAMP) - Creation timestamp

#### 2. `events_log` - Event history
- `id` (TEXT, PRIMARY KEY) - Event UUID
- `source` (TEXT, NOT NULL) - Event source (tiktok, saweria, etc.)
- `type` (TEXT, NOT NULL) - Event type (chat, gift, donation, etc.)
- `payload` (TEXT, NOT NULL) - JSON event data
- `timestamp` (TIMESTAMP, NOT NULL) - Event timestamp
- `processed` (BOOLEAN) - Whether event has been processed
- `created_at` (TIMESTAMP) - Creation timestamp

#### 3. `connections` - External service connections (Phase 2)
- `id` (TEXT, PRIMARY KEY) - Connection ID
- `type` (TEXT, ENUM) - Connection type (tiktok, obs, donation_*)
- `name` (TEXT, NOT NULL) - Connection name
- `config` (JSON, NOT NULL) - Connection configuration
- `enabled` (BOOLEAN) - Whether connection is enabled
- `last_status` (TEXT, ENUM) - Last connection status
- `last_checked` (TIMESTAMP) - Last status check
- `last_error` (TEXT) - Last error message
- `error_count` (INTEGER) - Error count
- `created_at`, `updated_at` (TIMESTAMP)

#### 4. `rules` - Rule engine rules (Phase 3)
- `id` (TEXT, PRIMARY KEY) - Rule ID
- `name` (TEXT, NOT NULL) - Rule name
- `enabled` (BOOLEAN) - Whether rule is enabled
- `trigger` (JSON, NOT NULL) - Trigger definition
- `conditions` (JSON, NOT NULL) - Conditions array
- `actions` (JSON, NOT NULL) - Actions array
- `cooldown_ms` (INTEGER) - Cooldown in milliseconds
- `priority` (INTEGER) - Execution priority
- `exec_count` (INTEGER) - Execution count
- `last_executed` (TIMESTAMP) - Last execution time
- `created_at`, `updated_at` (TIMESTAMP)

#### 5. `widgets` - Overlay widgets (Phase 4)
- `id` (TEXT, PRIMARY KEY) - Widget ID
- `type` (TEXT, ENUM) - Widget type (alert, chat, goal, etc.)
- `name` (TEXT, NOT NULL) - Widget name
- `config` (JSON, NOT NULL) - Widget configuration
- `token` (TEXT, UNIQUE, NOT NULL) - Access token
- `enabled` (BOOLEAN) - Whether widget is enabled
- `created_at`, `updated_at` (TIMESTAMP)

#### 6. `sounds` - Soundboard sounds (Phase 4)
- `id` (TEXT, PRIMARY KEY) - Sound ID
- `name` (TEXT, NOT NULL) - Sound name
- `file_path` (TEXT, NOT NULL) - File path
- `volume` (INTEGER) - Volume (0-100)
- `enabled` (BOOLEAN) - Whether sound is enabled
- `tags` (TEXT) - Comma-separated tags
- `created_at` (TIMESTAMP)

#### 7. `stats_session` - Streaming session statistics (Phase 4)
- `id` (TEXT, PRIMARY KEY) - Stats ID
- `session_id` (TEXT, NOT NULL) - Session identifier
- `start_time`, `end_time` (TIMESTAMP) - Session timing
- Viewer counts: `total_viewers`, `peak_viewers`
- Gift stats: `total_gifts`, `total_diamonds`
- Donation stats: `total_donations`, `total_donation_amount`
- Top gifter info: `top_gifter_id`, `top_gifter_name`, `top_gifter_amount`
- `created_at` (TIMESTAMP)

#### 8. `goals` - Streaming goals (Phase 4)
- `id` (TEXT, PRIMARY KEY) - Goal ID
- `title` (TEXT, NOT NULL) - Goal title
- `target` (INTEGER, NOT NULL) - Target value
- `current` (INTEGER) - Current value
- `source` (TEXT, ENUM) - Goal source (diamond, donation, etc.)
- `enabled` (BOOLEAN) - Whether goal is enabled
- `start_time`, `end_time` (TIMESTAMP) - Goal period
- `completed` (BOOLEAN) - Whether goal is completed
- `completed_at` (TIMESTAMP) - Completion time
- `created_at`, `updated_at` (TIMESTAMP)

#### 9. `drizzle_migrations` - Migration tracking (Drizzle internal)
- `id` (INTEGER, PRIMARY KEY, AUTOINCREMENT)
- `name` (TEXT, NOT NULL) - Migration name
- `hash` (TEXT, NOT NULL) - Migration hash
- `executed_at` (TIMESTAMP) - Execution time

### Indexes
- `idx_events_log_timestamp` - Timestamp DESC untuk event queries
- `idx_events_log_source` - Source field untuk filtering

## Migration Commands

### Available Scripts
```bash
# Generate migration from schema changes
bun run db:generate

# Apply pending migrations
bun run db:migrate

# Open Drizzle Studio (web UI)
bun run db:studio

# Push schema changes without migrations (development only)
bun run db:push

# Drop all tables (DANGEROUS - development only)
bun run db:drop

# Check for schema differences
bun run db:check
```

### Workflow

#### 1. Development Workflow
```bash
# 1. Make changes to schema.ts
# 2. Generate migration
bun run db:generate

# 3. Review generated SQL in drizzle/ folder
# 4. Apply migration
bun run db:migrate

# 5. Test changes
bun run dev
```

#### 2. Production Deployment
```bash
# 1. Build application
bun run build

# 2. Run migrations before starting
bun run db:migrate

# 3. Start application
bun run start
```

## Migration Files

### Location
Migrations disimpan di: `apps/server/drizzle/`

### Naming Convention
- `0000_initial_schema.sql` - Initial schema
- `0001_add_feature_x.sql` - Feature additions
- `0002_modify_table_y.sql` - Schema modifications

### File Structure
```sql
-- Migration: 0001_add_connections_table.sql
-- Created: 2024-12-10

-- +goose Up
-- SQL in this section is executed when the migration is applied.
CREATE TABLE connections (
  id TEXT PRIMARY KEY,
  type TEXT NOT NULL,
  name TEXT NOT NULL,
  config TEXT NOT NULL,
  -- ... other columns
);

-- +goose Down  
-- SQL in this section is executed when the migration is rolled back.
DROP TABLE connections;
```

## Best Practices

### 1. Safe Schema Changes
- Always generate migrations untuk perubahan schema
- Test migrations di development environment terlebih dahulu
- Backup database sebelum apply migrations di production

### 2. Data Migration
```sql
-- Example: Data migration
INSERT INTO new_table (id, name, config)
SELECT id, name, json_object('type', type, 'config', config)
FROM old_table;
```

### 3. Rollback Planning
- Setiap migration harus memiliki `DOWN` section
- Test rollback procedure
- Document breaking changes

### 4. Version Control
- Commit migration files ke Git
- Jangan edit migration files yang sudah di-apply
- Gunakan sequential numbering

## Troubleshooting

### Common Issues

#### 1. Migration Conflicts
```bash
# Check applied migrations
sqlite3 data/tikwiwid.db "SELECT * FROM drizzle_migrations;"

# Jika ada conflict, manual intervention mungkin diperlukan
```

#### 2. Schema Drift
```bash
# Check for differences
bun run db:check

# Jika ada drift, generate migration
bun run db:generate
```

#### 3. Rollback Failed Migration
```sql
-- Manual rollback jika diperlukan
DELETE FROM drizzle_migrations WHERE name = 'failed_migration';
-- Manual SQL untuk revert changes
```

## Environment Configuration

### Development
```bash
# SQLite file-based database
DATA_DIR=./data
DATABASE_URL= # Optional, defaults to DATA_DIR/tikwiwid.db
```

### Production
```bash
# Consider PostgreSQL untuk production
DATABASE_URL=postgresql://user:password@localhost:5432/tikwiwid
```

## Monitoring

### Migration Status
```sql
-- Check applied migrations
SELECT * FROM drizzle_migrations ORDER BY executed_at DESC;

-- Check schema version
SELECT MAX(id) as current_version FROM drizzle_migrations;
```

### Schema Health
```sql
-- Check table sizes
SELECT name, COUNT(*) as row_count 
FROM sqlite_master 
WHERE type='table' 
GROUP BY name 
ORDER BY row_count DESC;

-- Check indexes
SELECT * FROM sqlite_master WHERE type='index';
```

## Related Documentation
- [Drizzle ORM Documentation](https://orm.drizzle.team/)
- [Drizzle Kit Documentation](https://orm.drizzle.team/kit-docs/overview)
- [SQLite Documentation](https://www.sqlite.org/docs.html)
- [Project Backend Plan](../../plans/BACKEND_PLAN.md)