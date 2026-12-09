/**
 * Drizzle Kit configuration untuk database migrations
 */

import type { Config } from 'drizzle-kit';
import { getConfig } from './src/lib/config';

// Initialize config untuk mendapatkan database path
const config = getConfig();

export default {
  schema: './src/db/schema.ts',
  out: './drizzle',
  dialect: 'sqlite',
  dbCredentials: {
    url: config.databasePath,
  },
  // Migration configuration
  verbose: true,
  strict: true,
  
  // Migration naming
  migrations: {
    prefix: 'timestamp',
    schema: 'drizzle',
    table: 'migrations',
  },
  
  // For SQLite
  driver: 'better-sqlite3',
  
  // Extensions
  extensions: {
    // Foreign key support
    foreignKeys: true,
  },
  
  // Migration policies
  policy: {
    // Drop columns safely
    dropColumn: 'safe',
    // Drop tables safely  
    dropTable: 'safe',
  },
  
  // Seed files
  seed: {
    directory: './seeds',
  },
} satisfies Config;