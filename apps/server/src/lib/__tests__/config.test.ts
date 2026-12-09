import { describe, expect, it, beforeEach, afterEach } from 'vitest';
import { 
  initializeConfig, 
  getConfig, 
  resetConfig, 
  getSafeConfigForLogging,
  validateConfigForStartup 
} from '../config';

describe('Configuration Management', () => {
  // Simpan original process.env
  const originalEnv = { ...process.env };
  
  beforeEach(() => {
    // Reset config sebelum setiap test
    resetConfig();
    // Reset process.env ke original state
    Object.keys(process.env).forEach(key => {
      delete process.env[key];
    });
    Object.assign(process.env, originalEnv);
  });
  
  afterEach(() => {
    resetConfig();
    // Restore original env
    Object.keys(process.env).forEach(key => {
      delete process.env[key];
    });
    Object.assign(process.env, originalEnv);
  });
  
  describe('initializeConfig', () => {
    it('menggunakan default values ketika environment variables tidak diset', () => {
      // Clear env untuk test default values
      Object.keys(process.env).forEach(key => {
        if (key.startsWith('NODE_ENV') || key.startsWith('HOST') || key.startsWith('PORT')) {
          delete process.env[key];
        }
      });
      
      const config = initializeConfig();
      
      expect(config.NODE_ENV).toBe('development');
      expect(config.HOST).toBe('127.0.0.1');
      expect(config.PORT).toBe(3000);
      expect(config.LOG_LEVEL).toBe('info');
      expect(config.isDevelopment).toBe(true);
      expect(config.isProduction).toBe(false);
    });
    
    it('menerima custom environment variables', () => {
      process.env.NODE_ENV = 'production';
      process.env.PORT = '8080';
      process.env.LOG_LEVEL = 'debug';
      process.env.DATA_DIR = '/custom/data';
      
      const config = initializeConfig();
      
      expect(config.NODE_ENV).toBe('production');
      expect(config.PORT).toBe(8080);
      expect(config.LOG_LEVEL).toBe('debug');
      expect(config.DATA_DIR).toBe('/custom/data');
      expect(config.isProduction).toBe(true);
    });
    
    it('menghasilkan overlay token jika tidak disediakan', () => {
      delete process.env.OVERLAY_TOKEN;
      
      const config = initializeConfig();
      
      expect(config.overlayToken).toBeDefined();
      expect(config.overlayToken.length).toBeGreaterThan(20); // 24 bytes in hex = 48 chars
    });
    
    it('menggunakan overlay token yang disediakan', () => {
      const testToken = 'test-token-1234567890';
      process.env.OVERLAY_TOKEN = testToken;
      
      const config = initializeConfig();
      
      expect(config.overlayToken).toBe(testToken);
    });
  });
  
  describe('getConfig', () => {
    it('melempar error jika config belum di-initialize', () => {
      resetConfig();
      
      expect(() => getConfig()).toThrow('Configuration belum di-initialize');
    });
    
    it('mengembalikan config yang sudah di-initialize', () => {
      process.env.NODE_ENV = 'test';
      const config = initializeConfig();
      const retrievedConfig = getConfig();
      
      expect(retrievedConfig).toBe(config);
      expect(retrievedConfig.NODE_ENV).toBe('test');
    });
  });
  
  describe('getSafeConfigForLogging', () => {
    it('mengembalikan config tanpa sensitive data', () => {
      process.env.OVERLAY_TOKEN = 'secret-token-123';
      process.env.OBS_WS_PASSWORD = 'obs-password';
      process.env.ENCRYPTION_KEY = 'encryption-key';
      
      initializeConfig();
      const safeConfig = getSafeConfigForLogging();
      
      expect(safeConfig.OVERLAY_TOKEN).toBe('***');
      expect(safeConfig.OBS_WS_PASSWORD).toBe('***');
      expect(safeConfig.ENCRYPTION_KEY).toBe('***');
      expect(safeConfig.NODE_ENV).toBeDefined();
      expect(safeConfig.PORT).toBeDefined();
      expect(safeConfig.isDevelopment).toBeDefined();
    });
    
    it('tidak menyertakan sensitive field yang tidak diset', () => {
      delete process.env.OVERLAY_TOKEN;
      delete process.env.OBS_WS_PASSWORD;
      
      initializeConfig();
      const safeConfig = getSafeConfigForLogging();
      
      expect(safeConfig.OVERLAY_TOKEN).toBeUndefined();
      expect(safeConfig.OBS_WS_PASSWORD).toBeUndefined();
    });
  });
  
  describe('validateConfigForStartup', () => {
    it('mengembalikan empty array untuk config yang valid', () => {
      process.env.NODE_ENV = 'development';
      process.env.OVERLAY_TOKEN = 'test-token';
      process.env.ENCRYPTION_KEY = 'test-key';
      // Feature flags default ke false, jadi tidak ada warnings
      
      initializeConfig();
      const warnings = validateConfigForStartup();
      
      expect(warnings).toEqual([]);
    });
    
    it('memberikan warning untuk production tanpa token', () => {
      process.env.NODE_ENV = 'production';
      delete process.env.OVERLAY_TOKEN;
      delete process.env.ENCRYPTION_KEY;
      
      initializeConfig();
      const warnings = validateConfigForStartup();
      
      expect(warnings).toContain('OVERLAY_TOKEN tidak diset di production. Menggunakan generated token.');
      expect(warnings).toContain('ENCRYPTION_KEY tidak diset di production. Menggunakan generated key.');
    });
    
    it('memberikan warning untuk debug log di production', () => {
      process.env.NODE_ENV = 'production';
      process.env.LOG_LEVEL = 'debug';
      
      initializeConfig();
      const warnings = validateConfigForStartup();
      
      expect(warnings).toContain('LOG_LEVEL=debug di production mode. Ini dapat mempengaruhi performance.');
    });
    
    it('memberikan warning untuk feature tanpa konfigurasi', () => {
      process.env.FEATURE_TIKTOK_CONNECTOR = 'true';
      process.env.FEATURE_OBS_INTEGRATION = 'true';
      delete process.env.TIKTOK_USERNAME;
      delete process.env.OBS_WS_PASSWORD;
      
      initializeConfig();
      const warnings = validateConfigForStartup();
      
      expect(warnings).toContain('TikTok connector dienable tapi TIKTOK_USERNAME tidak diset.');
      expect(warnings).toContain('OBS integration dienable tapi OBS_WS_PASSWORD tidak diset.');
    });
  });
  
  describe('CORS origins parsing', () => {
    it('mem-parsing multiple CORS origins', () => {
      process.env.CORS_ORIGINS = 'http://localhost:3000,https://example.com,http://test.local';
      
      const config = initializeConfig();
      
      expect(config.corsOrigins).toEqual([
        'http://localhost:3000',
        'https://example.com',
        'http://test.local'
      ]);
    });
    
    it('membersihkan whitespace dari CORS origins', () => {
      process.env.CORS_ORIGINS = '  http://localhost:3000 , https://example.com  ';
      
      const config = initializeConfig();
      
      expect(config.corsOrigins).toEqual([
        'http://localhost:3000',
        'https://example.com'
      ]);
    });
    
    it('menggunakan default CORS origins', () => {
      delete process.env.CORS_ORIGINS;
      
      const config = initializeConfig();
      
      expect(config.corsOrigins).toEqual([
        'http://127.0.0.1:5173',
        'http://127.0.0.1:5174'
      ]);
    });
  });
  
  describe('Data paths', () => {
    it('menggunakan DATA_DIR untuk data path', () => {
      process.env.DATA_DIR = '/custom/data';
      
      const config = initializeConfig();
      
      expect(config.dataPath).toBe('/custom/data');
      expect(config.databasePath).toBe('/custom/data/tikwiwid.db');
    });
    
    it('menggunakan DATABASE_URL jika disediakan', () => {
      process.env.DATA_DIR = '/custom/data';
      process.env.DATABASE_URL = 'sqlite:/absolute/path/db.sqlite';
      
      const config = initializeConfig();
      
      expect(config.databasePath).toBe('sqlite:/absolute/path/db.sqlite');
    });
  });
});