/**
 * Database migration utilities untuk Tikwiwid
 * Note: Uses console for logging during initialization since logger might not be ready yet
 */

import { drizzle } from 'drizzle-orm/better-sqlite3'
import { migrate } from 'drizzle-orm/better-sqlite3/migrator'
import Database from 'better-sqlite3'
import { mkdirSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { getConfig } from '../lib/config'

/**
 * Initialize database dengan migration
 */
export async function initializeDatabase(): Promise<void> {
  const config = getConfig()
  const databasePath = config.databasePath
  
  // Ensure data directory exists
  mkdirSync(dirname(databasePath), { recursive: true })
  
  console.log('[DB] Initializing database:', databasePath)
  
  const sqlite = new Database(databasePath)
  
  try {
    // Enable WAL mode untuk better concurrency
    sqlite.pragma('journal_mode = WAL')
    sqlite.pragma('foreign_keys = ON')
    sqlite.pragma('busy_timeout = 5000')
    
    const db = drizzle(sqlite)
    
    // Run migrations jika ada
    await runMigrations(sqlite, databasePath)
    
    // Verify schema
    await verifySchema(sqlite)
    
    console.log('[DB] Database initialized successfully')
    
  } catch (error) {
    console.error('[DB] Failed to initialize database:', error)
    sqlite.close()
    throw error
  }
}

/**
 * Run database migrations
 */
async function runMigrations(sqlite: Database.Database, databasePath: string): Promise<void> {
  const db = drizzle(sqlite)
  const migrationsFolder = resolve(import.meta.dirname, '../../../drizzle')
  
  try {
    console.log('[DB] Running database migrations')
    
    await migrate(db, { migrationsFolder })
    
    console.log('[DB] Database migrations completed')
    
  } catch (error) {
    // Check if migrations folder exists
    const fs = await import('node:fs')
    if (!fs.existsSync(migrationsFolder)) {
      console.log('[DB] Migrations folder not found, creating initial schema')
      await createInitialSchema(sqlite)
    } else {
      console.error('[DB] Database migration failed:', error)
      throw error
    }
  }
}

/**
 * Create initial schema jika migrations folder tidak ada
 */
async function createInitialSchema(sqlite: Database.Database): Promise<void> {
  console.log('[DB] Creating initial database schema')
  
  // Create tables first
  sqlite.exec(`
    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY NOT NULL,
      value TEXT NOT NULL,
      updated_at INTEGER,
      created_at INTEGER
    );
    
    CREATE TABLE IF NOT EXISTS events_log (
      id TEXT PRIMARY KEY NOT NULL,
      source TEXT NOT NULL,
      type TEXT NOT NULL,
      payload TEXT NOT NULL,
      timestamp INTEGER NOT NULL,
      service_transaction_id TEXT,
      processed INTEGER DEFAULT 0,
      created_at INTEGER
    );
    
    CREATE TABLE IF NOT EXISTS drizzle_migrations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      hash TEXT NOT NULL,
      executed_at INTEGER
    );
  `)
  
  // Create indexes separately
  sqlite.exec(`
    CREATE INDEX IF NOT EXISTS idx_events_log_timestamp ON events_log(timestamp DESC);
    CREATE INDEX IF NOT EXISTS idx_events_log_source ON events_log(source);
  `)
  
  // Create unique constraint for donations
  try {
    sqlite.exec(`
      CREATE UNIQUE INDEX IF NOT EXISTS idx_events_log_unique_donation 
      ON events_log(source, service_transaction_id) 
      WHERE service_transaction_id IS NOT NULL;
    `)
  } catch (error) {
    // Index creation might fail on some SQLite versions, but that's okay
    // The constraint is enforced by the application logic
    console.log('[DB] Warning: Could not create unique donation index:', (error as Error).message)
  }
  
  // Insert migration record
  sqlite.exec(`
    INSERT OR IGNORE INTO drizzle_migrations (name, hash) 
    VALUES ('0000_initial_schema.sql', 'initial');
  `)
  
  console.log('[DB] Initial schema created successfully')
}

/**
 * Verify database schema
 */
async function verifySchema(sqlite: Database.Database): Promise<void> {
  const requiredTables = [
    'settings',
    'events_log',
    'drizzle_migrations'
  ]
  
  const missingTables: string[] = []
  
  for (const table of requiredTables) {
    const result = sqlite
      .prepare(`SELECT name FROM sqlite_master WHERE type='table' AND name=?`)
      .get(table)
    
    if (!result) {
      missingTables.push(table)
    }
  }
  
  if (missingTables.length > 0) {
    throw new Error(`Missing required tables: ${missingTables.join(', ')}`)
  }
  
  console.log('[DB] Database schema verified')
}

/**
 * Get current schema version
 */
async function getSchemaVersion(sqlite: Database.Database): Promise<number> {
  try {
    const result = sqlite
      .prepare(`SELECT MAX(id) as version FROM drizzle_migrations`)
      .get() as { version: number | null }
    
    return result.version || 0
  } catch (error) {
    return 0
  }
}

/**
 * Backup database
 */
export async function backupDatabase(): Promise<string> {
  const config = getConfig()
  const databasePath = config.databasePath
  const backupPath = `${databasePath}.backup-${Date.now()}`
  
  const fs = await import('node:fs')
  
  try {
    console.log('[DB] Creating database backup:', backupPath)
    
    fs.copyFileSync(databasePath, backupPath)
    
    console.log('[DB] Database backup created successfully')
    
    return backupPath
    
  } catch (error) {
    console.error('[DB] Failed to create database backup:', error)
    throw error
  }
}

/**
 * Restore database from backup
 */
export async function restoreDatabase(backupPath: string): Promise<void> {
  const config = getConfig()
  const databasePath = config.databasePath
  
  const fs = await import('node:fs')
  
  if (!fs.existsSync(backupPath)) {
    throw new Error(`Backup file not found: ${backupPath}`)
  }
  
  try {
    console.log('[DB] Restoring database from backup:', backupPath)
    
    const currentBackup = await backupDatabase()
    
    try {
      fs.copyFileSync(backupPath, databasePath)
      console.log('[DB] Database restored successfully')
      
    } catch (restoreError) {
      console.error('[DB] Restore failed, restoring original database')
      fs.copyFileSync(currentBackup, databasePath)
      throw restoreError
    }
    
  } catch (error) {
    console.error('[DB] Failed to restore database:', error)
    throw error
  }
}

/**
 * Get database statistics
 */
export async function getDatabaseStats(): Promise<Record<string, unknown>> {
  const config = getConfig()
  const databasePath = config.databasePath
  
  const sqlite = new Database(databasePath, { readonly: true })
  
  try {
    const tables = sqlite
      .prepare(`SELECT name FROM sqlite_master WHERE type='table' ORDER BY name`)
      .all() as Array<{ name: string }>
    
    const stats: Record<string, unknown> = {
      path: databasePath,
      tables: [],
      totalSize: 0,
    }
    
    for (const { name } of tables) {
      const countResult = sqlite
        .prepare(`SELECT COUNT(*) as count FROM ${name}`)
        .get() as { count: number }
      
      (stats.tables as Array<Record<string, unknown>>).push({
        name,
        rowCount: countResult.count,
      })
    }
    
    return stats
    
  } finally {
    sqlite.close()
  }
}

/**
 * Database health check
 */
export async function checkDatabaseHealth(): Promise<{
  status: 'healthy' | 'degraded' | 'unhealthy'
  latency_ms: number
  error?: string
}> {
  const start = Date.now()
  
  try {
    const config = getConfig()
    const sqlite = new Database(config.databasePath, { readonly: true })
    
    sqlite.prepare(`SELECT 1 as test`).get()
    
    const latency = Date.now() - start
    
    const requiredTables = ['settings', 'events_log']
    const missingTables: string[] = []
    
    for (const table of requiredTables) {
      const result = sqlite
        .prepare(`SELECT name FROM sqlite_master WHERE type='table' AND name=?`)
        .get(table)
      
      if (!result) {
        missingTables.push(table)
      }
    }
    
    sqlite.close()
    
    if (missingTables.length > 0) {
      return {
        status: 'degraded',
        latency_ms: latency,
        error: `Missing tables: ${missingTables.join(', ')}`,
      }
    }
    
    return {
      status: 'healthy',
      latency_ms: latency,
    }
    
  } catch (error) {
    return {
      status: 'unhealthy',
      latency_ms: Date.now() - start,
      error: (error as Error).message,
    }
  }
}