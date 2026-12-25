/**
 * Structured logging utility untuk Tikwiwid backend
 * Menggunakan Pino yang sudah di-configure di Fastify, dengan wrapper tambahan
 */

import { randomBytes } from 'node:crypto';
import type { FastifyBaseLogger, FastifyRequest } from 'fastify';

export type LogLevel = 'debug' | 'info' | 'warn' | 'error' | 'fatal';

export interface LogContext {
  requestId?: string;
  userId?: string;
  clientIp?: string;
  userAgent?: string;
  [key: string]: unknown;
}

export class Logger {
  private baseLogger: FastifyBaseLogger;
  private requestId?: string;
  private context: LogContext = {};

  constructor(baseLogger: FastifyBaseLogger, initialContext: LogContext = {}) {
    this.baseLogger = baseLogger;
    this.context = { ...initialContext };
  }

  // Set context untuk logger instance
  setContext(context: LogContext): void {
    this.context = { ...this.context, ...context };
  }

  // Set request ID
  setRequestId(requestId: string): void {
    this.requestId = requestId;
    this.context.requestId = requestId;
  }

  // Generate request ID baru
  generateRequestId(): string {
    const requestId = randomBytes(8).toString('hex');
    this.setRequestId(requestId);
    return requestId;
  }

  // Helper untuk merge context
  private mergeContext(additionalContext?: Record<string, unknown>) {
    return {
      ...this.context,
      ...additionalContext,
      timestamp: new Date().toISOString(),
    };
  }

  // Log methods
  debug(message: string, context?: Record<string, unknown>): void {
    this.baseLogger.debug({ ...this.mergeContext(context) }, message);
  }

  info(message: string, context?: Record<string, unknown>): void {
    this.baseLogger.info({ ...this.mergeContext(context) }, message);
  }

  warn(message: string, context?: Record<string, unknown>): void {
    this.baseLogger.warn({ ...this.mergeContext(context) }, message);
  }

  error(message: string, error?: Error, context?: Record<string, unknown>): void {
    const errorContext = error ? {
      errorName: error.name,
      errorMessage: error.message,
      errorStack: error.stack,
      ...(error instanceof Error && 'code' in error ? { errorCode: (error as any).code } : {})
    } : {};

    this.baseLogger.error(
      { 
        ...this.mergeContext(context),
        ...errorContext 
      }, 
      message
    );
  }

  fatal(message: string, error?: Error, context?: Record<string, unknown>): void {
    const errorContext = error ? {
      errorName: error.name,
      errorMessage: error.message,
      errorStack: error.stack,
    } : {};

    this.baseLogger.fatal(
      { 
        ...this.mergeContext(context),
        ...errorContext 
      }, 
      message
    );
  }

  // Request logging helpers
  logRequest(request: FastifyRequest): void {
    const { method, headers, ip } = request;
    const url = request.url.split("?")[0];
    
    this.info('Request diterima', {
      method,
      url,
      clientIp: ip,
      userAgent: headers['user-agent'],
      contentType: headers['content-type'],
      contentLength: headers['content-length'],
    });
  }

  logResponse(request: FastifyRequest, statusCode: number, responseTime: number): void {
    const { method } = request;
    const url = request.url.split("?")[0];
    
    const level = statusCode >= 500 ? 'error' : 
                  statusCode >= 400 ? 'warn' : 'info';
    
    const logContext = {
      method,
      url,
      statusCode,
      responseTime,
    };

    const message = `Request selesai: ${method} ${url} - ${statusCode} (${responseTime}ms)`;
    
    if (level === 'error') {
      this.error(message, undefined, logContext);
    } else if (level === 'warn') {
      this.warn(message, logContext);
    } else {
      this.info(message, logContext);
    }
  }

  // Application lifecycle logging
  logStartup(port: number, host: string): void {
    this.info(`Server Tikwiwid starting di ${host}:${port}`, {
      service: 'tikwiwid-backend',
      version: process.env.npm_package_version || '0.0.1',
      nodeVersion: process.version,
      environment: process.env.NODE_ENV || 'development',
    });
  }

  logShutdown(signal: string): void {
    this.info(`Server menerima sinyal ${signal}, shutdown dimulai`, {
      signal,
      timestamp: new Date().toISOString(),
    });
  }

  // Database logging
  logDbQuery(query: string, params?: unknown[], duration?: number): void {
    this.debug('Database query dieksekusi', {
      query,
      params: params ? JSON.stringify(params) : undefined,
      duration,
      type: 'database',
    });
  }

  logDbError(query: string, error: Error, params?: unknown[]): void {
    this.error('Database query error', error, {
      query,
      params: params ? JSON.stringify(params) : undefined,
      type: 'database',
    });
  }

  // WebSocket logging
  logWsConnection(channel: string, clientId: string): void {
    this.info('WebSocket client connected', {
      channel,
      clientId,
      type: 'websocket',
    });
  }

  logWsDisconnection(channel: string, clientId: string, reason?: string): void {
    this.info('WebSocket client disconnected', {
      channel,
      clientId,
      reason,
      type: 'websocket',
    });
  }

  logWsError(channel: string, clientId: string, error: Error): void {
    this.error('WebSocket error', error, {
      channel,
      clientId,
      type: 'websocket',
    });
  }

  // Create child logger dengan context tambahan
  child(additionalContext: LogContext): Logger {
    const childLogger = new Logger(this.baseLogger, { ...this.context, ...additionalContext });
    if (this.requestId) {
      childLogger.setRequestId(this.requestId);
    }
    return childLogger;
  }
}

// Global logger instance (akan di-initialize di index.ts)
let globalLogger: Logger | null = null;

export function getLogger(): Logger {
  if (!globalLogger) {
    throw new Error('Logger belum di-initialize. Panggil initializeLogger() terlebih dahulu.');
  }
  return globalLogger;
}

export function initializeLogger(baseLogger: FastifyBaseLogger): Logger {
  globalLogger = new Logger(baseLogger, {
    service: 'tikwiwid-backend',
    environment: process.env.NODE_ENV || 'development',
  });
  return globalLogger;
}

// Convenience functions untuk penggunaan langsung
export function logDebug(message: string, context?: Record<string, unknown>): void {
  getLogger().debug(message, context);
}

export function logInfo(message: string, context?: Record<string, unknown>): void {
  getLogger().info(message, context);
}

export function logWarn(message: string, context?: Record<string, unknown>): void {
  getLogger().warn(message, context);
}

export function logError(message: string, error?: Error, context?: Record<string, unknown>): void {
  getLogger().error(message, error, context);
}

export function logFatal(message: string, error?: Error, context?: Record<string, unknown>): void {
  getLogger().fatal(message, error, context);
}