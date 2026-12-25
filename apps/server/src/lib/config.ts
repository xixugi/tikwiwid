/**
 * Configuration management untuk Tikwiwid backend
 * Menggunakan Zod untuk validation dengan environment-specific defaults
 */

import { z } from 'zod';
import { randomBytes } from 'node:crypto';
import { logError } from './logger';

// Schema untuk environment variables
const envSchema = z.object({
  // Server configuration
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  HOST: z.string().default('127.0.0.1'),
  PORT: z.coerce.number().int().positive().max(65535).default(3000),
  
  // Logging
  LOG_LEVEL: z.enum(['debug', 'info', 'warn', 'error', 'fatal']).default('info'),
  LOG_PRETTY: z.coerce.boolean().default(false),
  
  // Database
  DATA_DIR: z.string().default('data'),
  DATABASE_URL: z.string().optional(),
  
  // Security
  OVERLAY_TOKEN: z.string().optional(),
  API_KEY: z.string().optional(),
  JWT_SECRET: z.string().optional(),
  ENCRYPTION_KEY: z.string().optional(),
  
  // External services
  TIKTOK_USERNAME: z.string().optional(),
  OBS_WS_HOST: z.string().default('localhost'),
  OBS_WS_PORT: z.coerce.number().int().positive().max(65535).default(4455),
  OBS_WS_PASSWORD: z.string().optional(),
  
  // Donation services
  SAWERIA_SECRET: z.string().optional(),
  TRAKTEER_SECRET: z.string().optional(),
  SOCIABUZZ_SECRET: z.string().optional(),
  GENERIC_WEBHOOK_TOKEN: z.string().optional(),
  
  // Rate limiting
  RATE_LIMIT_MAX: z.coerce.number().int().positive().default(100),
  RATE_LIMIT_WINDOW_MS: z.coerce.number().int().positive().default(60000),
  
  // CORS
  CORS_ORIGINS: z.string().default('http://127.0.0.1:5173,http://127.0.0.1:5174'),
  
  // Feature flags
  FEATURE_TIKTOK_CONNECTOR: z.coerce.boolean().default(false),
  FEATURE_OBS_INTEGRATION: z.coerce.boolean().default(false),
  FEATURE_DONATIONS: z.coerce.boolean().default(false),
});

// Type inference dari schema
export type EnvConfig = z.infer<typeof envSchema>;

// Extended configuration dengan computed values
export interface AppConfig extends EnvConfig {
  isDevelopment: boolean;
  isProduction: boolean;
  isTest: boolean;
  corsOrigins: string[];
  dataPath: string;
  databasePath: string;
  overlayToken: string;
  encryptionKey: string;
}

// Default configuration (untuk testing)
const defaultConfig: Partial<AppConfig> = {
  NODE_ENV: 'development',
  HOST: '127.0.0.1',
  PORT: 3000,
  LOG_LEVEL: 'info',
  LOG_PRETTY: false,
  DATA_DIR: 'data',
};

// Global config instance
let config: AppConfig | null = null;

/**
 * Validate and parse environment variables
 */
function parseEnv(): EnvConfig {
  try {
    return envSchema.parse(process.env);
  } catch (error) {
    if (error instanceof z.ZodError) {
      const issues = error.issues;
      const errors = issues.map((issue: any) => 
        `- ${issue.path.join('.')}: ${issue.message}`
      ).join('\n');
      
      logError('Environment validation failed', error as Error);
      console.error('❌ Environment variable errors:\n' + errors);
      console.error('\nRequired environment variables:');
      console.error('  NODE_ENV    - development, production, or test');
      console.error('  HOST        - Server host (default: 127.0.0.1)');
      console.error('  PORT        - Server port (default: 3000)');
      console.error('  LOG_LEVEL   - debug, info, warn, error, fatal');
      console.error('  DATA_DIR    - Directory for data files (default: data)');
      
      process.exit(1);
    }
    throw error;
  }
}

/**
 * Generate secure random token jika tidak disediakan
 */
function generateSecureToken(length: number = 32): string {
  return randomBytes(length).toString('hex');
}

/**
 * Compute derived configuration values
 */
function computeConfig(env: EnvConfig): AppConfig {
  const isDevelopment = env.NODE_ENV === 'development';
  const isProduction = env.NODE_ENV === 'production';
  const isTest = env.NODE_ENV === 'test';
  
  // Parse CORS origins
  const corsOrigins = env.CORS_ORIGINS
    .split(',')
    .map(origin => origin.trim())
    .filter(origin => origin.length > 0);
  
  // Data paths
  const dataPath = env.DATA_DIR;
  const databasePath = env.DATABASE_URL || `${dataPath}/tikwiwid.db`;
  
  // Generate tokens jika tidak disediakan
  const overlayToken = env.OVERLAY_TOKEN || generateSecureToken(24);
  const encryptionKey = env.ENCRYPTION_KEY || generateSecureToken(32);
  
  return {
    ...env,
    isDevelopment,
    isProduction,
    isTest,
    corsOrigins,
    dataPath,
    databasePath,
    overlayToken,
    encryptionKey,
  };
}

/**
 * Initialize configuration
 */
export function initializeConfig(): AppConfig {
  if (config) {
    return config;
  }
  
  const env = parseEnv();
  config = computeConfig(env);
  
  return config;
}

/**
 * Get configuration (harus di-initialize dulu)
 */
export function getConfig(): AppConfig {
  if (!config) {
    throw new Error('Configuration belum di-initialize. Panggil initializeConfig() terlebih dahulu.');
  }
  return config;
}

/**
 * Reset configuration (untuk testing)
 */
export function resetConfig(): void {
  config = null;
}

/**
 * Validate configuration untuk startup
 */
export function validateConfigForStartup(): string[] {
  const cfg = getConfig();
  const warnings: string[] = [];
  
  // Production warnings
  if (cfg.isProduction) {
    if (!cfg.OVERLAY_TOKEN) {
      warnings.push('OVERLAY_TOKEN tidak diset di production. Menggunakan generated token.');
    }
    
    if (!cfg.ENCRYPTION_KEY) {
      warnings.push('ENCRYPTION_KEY tidak diset di production. Menggunakan generated key.');
    }
    
    if (cfg.LOG_LEVEL === 'debug') {
      warnings.push('LOG_LEVEL=debug di production mode. Ini dapat mempengaruhi performance.');
    }
  }
  
  // Development recommendations
  if (cfg.isDevelopment) {
    if (cfg.LOG_PRETTY) {
      warnings.push('LOG_PRETTY=true di development. Pastikan pino-pretty terinstall.');
    }
  }
  
  // Feature warnings
  if (cfg.FEATURE_TIKTOK_CONNECTOR && !cfg.TIKTOK_USERNAME) {
    warnings.push('TikTok connector dienable tapi TIKTOK_USERNAME tidak diset.');
  }
  
  if (cfg.FEATURE_OBS_INTEGRATION && !cfg.OBS_WS_PASSWORD) {
    warnings.push('OBS integration dienable tapi OBS_WS_PASSWORD tidak diset.');
  }
  
  return warnings;
}

/**
 * Get configuration untuk logging (tanpa sensitive data)
 */
export function getSafeConfigForLogging(): Record<string, unknown> {
  const cfg = getConfig();
  
  return {
    NODE_ENV: cfg.NODE_ENV,
    HOST: cfg.HOST,
    PORT: cfg.PORT,
    LOG_LEVEL: cfg.LOG_LEVEL,
    DATA_DIR: cfg.DATA_DIR,
    isDevelopment: cfg.isDevelopment,
    isProduction: cfg.isProduction,
    isTest: cfg.isTest,
    corsOrigins: cfg.corsOrigins.length,
    features: {
      tiktok: cfg.FEATURE_TIKTOK_CONNECTOR,
      obs: cfg.FEATURE_OBS_INTEGRATION,
      donations: cfg.FEATURE_DONATIONS,
    },
    // Mask sensitive fields
    OVERLAY_TOKEN: cfg.OVERLAY_TOKEN ? '***' : undefined,
    API_KEY: cfg.API_KEY ? '***' : undefined,
    JWT_SECRET: cfg.JWT_SECRET ? '***' : undefined,
    ENCRYPTION_KEY: cfg.ENCRYPTION_KEY ? '***' : undefined,
    OBS_WS_PASSWORD: cfg.OBS_WS_PASSWORD ? '***' : undefined,
  };
}

/**
 * Configuration documentation
 */
export function printConfigDocumentation(): void {
  console.log('\n📋 Tikwiwid Configuration Documentation');
  console.log('=====================================\n');
  
  console.log('Environment Variables:');
  console.log('---------------------');
  
  const envVars = [
    { var: 'NODE_ENV', default: 'development', desc: 'Runtime environment' },
    { var: 'HOST', default: '127.0.0.1', desc: 'Server host address' },
    { var: 'PORT', default: '3000', desc: 'Server port' },
    { var: 'LOG_LEVEL', default: 'info', desc: 'Logging level' },
    { var: 'LOG_PRETTY', default: 'false', desc: 'Enable pretty logging' },
    { var: 'DATA_DIR', default: 'data', desc: 'Data directory' },
    { var: 'OVERLAY_TOKEN', default: 'auto-generated', desc: 'WebSocket overlay token' },
    { var: 'CORS_ORIGINS', default: 'http://127.0.0.1:5173,http://127.0.0.1:5174', desc: 'Allowed CORS origins' },
    { var: 'TIKTOK_USERNAME', default: 'none', desc: 'TikTok username for LIVE' },
    { var: 'OBS_WS_HOST', default: 'localhost', desc: 'OBS WebSocket host' },
    { var: 'OBS_WS_PORT', default: '4455', desc: 'OBS WebSocket port' },
    { var: 'OBS_WS_PASSWORD', default: 'none', desc: 'OBS WebSocket password' },
  ];
  
  envVars.forEach(({ var: envVar, default: defaultValue, desc }) => {
    console.log(`  ${envVar.padEnd(20)} ${desc}`);
    console.log(`    Default: ${defaultValue}`);
    console.log('');
  });
  
  console.log('\nFeature Flags:');
  console.log('-------------');
  console.log('  FEATURE_TIKTOK_CONNECTOR  Enable TikTok LIVE connector');
  console.log('  FEATURE_OBS_INTEGRATION   Enable OBS Studio integration');
  console.log('  FEATURE_DONATIONS         Enable donation integrations');
  console.log('');
  
  console.log('Example .env file:');
  console.log('------------------');
  console.log(`
NODE_ENV=development
HOST=127.0.0.1
PORT=3000
LOG_LEVEL=info
DATA_DIR=./data
TIKTOK_USERNAME=your_tiktok_username
OBS_WS_PASSWORD=your_obs_password
CORS_ORIGINS=http://localhost:5173,http://localhost:5174
  `.trim());
}