/**
 * Request ID tracking untuk correlation logs
 */

import { randomBytes } from 'node:crypto';
import type { FastifyRequest, FastifyReply } from 'fastify';
import { getLogger } from './logger';

const REQUEST_ID_HEADER = 'x-request-id';
const REQUEST_ID_PROPERTY = 'requestId';

/**
 * Generate request ID baru
 */
export function generateRequestId(): string {
  return randomBytes(8).toString('hex');
}

/**
 * Get request ID dari request atau generate baru
 */
export function getOrCreateRequestId(request: FastifyRequest): string {
  // Coba dapatkan dari header
  const headerId = request.headers[REQUEST_ID_HEADER] as string;
  if (headerId && typeof headerId === 'string') {
    return headerId;
  }

  // Coba dapatkan dari property request (jika sudah diset oleh middleware)
  if ((request as any)[REQUEST_ID_PROPERTY]) {
    return (request as any)[REQUEST_ID_PROPERTY];
  }

  // Generate baru
  return generateRequestId();
}

/**
 * Set request ID ke request object dan reply headers
 */
export function setRequestId(request: FastifyRequest, reply: FastifyReply, requestId: string): void {
  // Set ke request object
  (request as any)[REQUEST_ID_PROPERTY] = requestId;
  
  // Set header di response
  reply.header(REQUEST_ID_HEADER, requestId);
  
  // Update logger context
  const logger = getLogger();
  logger.setRequestId(requestId);
}

/**
 * Middleware untuk Fastify yang menambahkan request ID tracking
 */
export function requestIdMiddleware(request: FastifyRequest, reply: FastifyReply, done: () => void): void {
  const requestId = getOrCreateRequestId(request);
  setRequestId(request, reply, requestId);
  
  // Tambahkan requestId ke logging context
  const logger = getLogger();
  logger.setContext({ requestId });
  
  done();
}

/**
 * Plugin Fastify untuk request ID
 */
export function requestIdPlugin(fastify: any, _options: any, done: () => void): void {
  // Add middleware
  fastify.addHook('onRequest', requestIdMiddleware);
  
  // Add decorator untuk akses request ID
  fastify.decorateRequest(REQUEST_ID_PROPERTY, null);
  
  done();
}

// Type declaration untuk Fastify decorator
declare module 'fastify' {
  interface FastifyRequest {
    requestId?: string;
  }
}

/**
 * Utility untuk mendapatkan request ID dari berbagai context
 */
export class RequestIdStore {
  private static currentId: string | null = null;

  /**
   * Set current request ID (untuk async context di luar request/response cycle)
   */
  static setCurrentId(requestId: string): void {
    RequestIdStore.currentId = requestId;
    
    // Update logger context jika logger sudah di-initialize
    try {
      const logger = getLogger();
      logger.setRequestId(requestId);
    } catch (error) {
      // Logger belum di-initialize, skip
    }
  }

  /**
   * Get current request ID
   */
  static getCurrentId(): string | null {
    return RequestIdStore.currentId;
  }

  /**
   * Clear current request ID
   */
  static clearCurrentId(): void {
    RequestIdStore.currentId = null;
  }

  /**
   * Run function dengan request ID context
   */
  static async withRequestId<T>(requestId: string, fn: () => Promise<T>): Promise<T> {
    const previousId = RequestIdStore.currentId;
    RequestIdStore.setCurrentId(requestId);
    
    try {
      return await fn();
    } finally {
      RequestIdStore.currentId = previousId;
      
      // Update logger context kembali ke previous
      if (previousId) {
        try {
          const logger = getLogger();
          logger.setRequestId(previousId);
        } catch (error) {
          // Logger belum di-initialize, skip
        }
      }
    }
  }
}

/**
 * Express-style middleware (alternative untuk Fastify)
 */
export function expressStyleRequestIdMiddleware(req: any, res: any, next: () => void): void {
  const requestId = getOrCreateRequestId(req as FastifyRequest);
  
  // Set ke request
  (req as any)[REQUEST_ID_PROPERTY] = requestId;
  
  // Set header di response
  res.setHeader(REQUEST_ID_HEADER, requestId);
  
  // Set di store untuk async operations
  RequestIdStore.setCurrentId(requestId);
  
  // Update logger
  const logger = getLogger();
  logger.setRequestId(requestId);
  
  next();
}

export default {
  generateRequestId,
  getOrCreateRequestId,
  setRequestId,
  requestIdMiddleware,
  requestIdPlugin,
  RequestIdStore,
  expressStyleRequestIdMiddleware,
};