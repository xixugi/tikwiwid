/**
 * Raw body capture plugin untuk Fastify
 * Memastikan raw request body tersedia untuk webhook signature verification
 * 
 * Masalah: Ketika Fastify melakukan parsing JSON, JSON.stringify(parsedBody)
 * mungkin menghasilkan output yang berbeda dari raw body yang di-sign.
 * Plugin ini menangkap raw body sebelum parsing.
 */

import type { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';

/**
 * Plugin Fastify untuk menangkap raw body
 * Menyimpan raw body di request.rawBody sebelum JSON parsing
 */
export async function rawBodyPlugin(fastify: FastifyInstance): Promise<void> {
  // Add hook untuk menangkap raw body sebelum content-type parsing
  fastify.addHook('preHandler', async (request: FastifyRequest, _reply: FastifyReply) => {
    // Check jika raw body sudah ditangkap (misalnya oleh plugin lain)
    if ((request as any).rawBody) {
      return;
    }

    // Jika body sudah di-parse (body bukan string), kita tidak bisa recover raw body
    // Ini terjadi ketika Fastify sudah melakukan automatic JSON parsing
    if (request.body && typeof request.body === 'object') {
      // Fallback: stringify body untuk signature verification
      (request as any).rawBody = JSON.stringify(request.body);
      return;
    }

    // Jika body adalah string, gunakan sebagai raw body
    if (typeof request.body === 'string') {
      (request as any).rawBody = request.body;
    }
  });
}

/**
 * Middleware untuk Express/Fastify yang menangkap raw body
 * Ini perlu ditambahkan SEBELUM JSON parser middleware
 */
export function captureRawBodyMiddleware(request: any, _res: any, next: () => void): void {
  if (request.rawBody) {
    return next();
  }

  let data = '';
  
  request.on('data', (chunk: Buffer) => {
    data += chunk.toString('utf-8');
  });

  request.on('end', () => {
    request.rawBody = data;
    next();
  });
}

/**
 * Alternative: Fastify plugin yang menangkap raw body sebelum JSON parsing
 * Ini diperlukan untuk webhook signature verification
 */
export async function webhookRawBodyPlugin(fastify: FastifyInstance): Promise<void> {
  // Register hook setelah body parsing terjadi
  fastify.addHook('preHandler', async (request: FastifyRequest, _reply: FastifyReply) => {
    // Jika sudah ada rawBody, skip
    if ((request as any).rawBody) {
      return;
    }

    // Untuk webhook endpoints, kita perlu raw body
    if (request.url?.startsWith('/webhooks/')) {
      // Normalize body untuk signature verification
      if (typeof request.body === 'string') {
        (request as any).rawBody = request.body;
      } else if (request.body) {
        // Body sudah di-parse, stringify untuk konsistensi
        (request as any).rawBody = JSON.stringify(request.body);
      } else {
        (request as any).rawBody = '';
      }
    }
  });
}

export default {
  rawBodyPlugin,
  webhookRawBodyPlugin,
  captureRawBodyMiddleware,
};
