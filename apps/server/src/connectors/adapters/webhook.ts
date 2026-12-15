import { createHmac, timingSafeEqual } from 'node:crypto';
import { z } from 'zod';
import { getLogger } from '../../lib/logger';

/**
 * Normalized donation event payload
 * Used internally before converting to AppEvent schema
 */
export interface DonationPayload {
  donorName: string;
  amount: number; // Always in base currency (IDR)
  currency: string;
  message?: string;
  timestamp: number;
  serviceTransactionId: string; // Unique ID from donation service
  source: 'saweria' | 'trakteer' | 'sociabuzz';
}

/**
 * Webhook validation result
 */
export interface WebhookValidationResult {
  isValid: boolean;
  error?: string;
}

/**
 * Base class for donation service webhook adapters
 * Handles signature validation, payload parsing, and event normalization
 */
export abstract class WebhookAdapter {
  protected serviceName: string;
  protected secret: string;

  constructor(serviceName: string, secret: string) {
    this.serviceName = serviceName;
    this.secret = secret;
  }

  /**
   * Validate webhook signature
   * Implementation varies by service
   */
  abstract validateSignature(
    body: string | Buffer,
    signature: string | null
  ): WebhookValidationResult;

  /**
   * Parse and normalize webhook payload to DonationPayload
   * Implementation varies by service
   */
  abstract parsePayload(body: unknown): DonationPayload | null;

  /**
   * Get service name
   */
  getServiceName(): string {
    return this.serviceName;
  }

  /**
   * Helper: Compute HMAC SHA256 signature
   * Used by services that use standard HMAC validation
   */
  protected computeHmacSha256(data: string | Buffer): string {
    const hmac = createHmac('sha256', this.secret);
    hmac.update(data);
    return hmac.digest('hex');
  }

  /**
   * Helper: Timing-safe signature comparison
   * Prevents timing attacks on signature verification
   */
  protected compareSignatures(provided: string, computed: string): boolean {
    try {
      return timingSafeEqual(
        Buffer.from(provided),
        Buffer.from(computed)
      );
    } catch {
      return false;
    }
  }

  /**
   * Helper: Validate required fields in object
   */
  protected validateRequiredFields(
    obj: unknown,
    fields: string[]
  ): obj is Record<string, unknown> {
    if (typeof obj !== 'object' || obj === null) {
      return false;
    }

    return fields.every(field => field in obj);
  }
}

/**
 * Saweria webhook adapter
 * Handles Saweria donation webhooks
 */
export class SaweriaWebhookAdapter extends WebhookAdapter {
  constructor(secret: string) {
    super('saweria', secret);
  }

  validateSignature(
    body: string | Buffer,
    signature: string | null
  ): WebhookValidationResult {
    if (!signature) {
      return {
        isValid: false,
        error: 'Missing X-Saweria-Signature header',
      };
    }

    const bodyStr = typeof body === 'string' ? body : body.toString('utf-8');
    const computed = this.computeHmacSha256(bodyStr);

    if (!this.compareSignatures(signature, computed)) {
      return {
        isValid: false,
        error: 'Invalid signature',
      };
    }

    return { isValid: true };
  }

  parsePayload(body: unknown): DonationPayload | null {
    let logger: ReturnType<typeof getLogger> | null = null;
    
    try {
      logger = getLogger();
    } catch {
      // Logger not initialized, continue without logging
    }

    // Saweria webhook payload schema
    const saweriaPayloadSchema = z.object({
      id: z.string(),
      amount: z.number().positive(),
      currency: z.string(),
      donor_name: z.string(),
      message: z.string().optional().nullable(),
      created_at: z.string(), // ISO 8601 timestamp
    });

    try {
      const payload = saweriaPayloadSchema.parse(body);

      return {
        donorName: payload.donor_name,
        amount: payload.amount,
        currency: payload.currency,
        message: payload.message || undefined,
        timestamp: new Date(payload.created_at).getTime(),
        serviceTransactionId: payload.id,
        source: 'saweria',
      };
    } catch (error) {
      if (logger) {
        logger.error(
          'Failed to parse Saweria webhook payload',
          error instanceof Error ? error : new Error(String(error)),
          { service: 'saweria' }
        );
      }
      return null;
    }
  }
}

/**
 * Trakteer webhook adapter
 * Handles Trakteer donation webhooks
 */
export class TrakteerWebhookAdapter extends WebhookAdapter {
  constructor(secret: string) {
    super('trakteer', secret);
  }

  validateSignature(
    body: string | Buffer,
    signature: string | null
  ): WebhookValidationResult {
    if (!signature) {
      return {
        isValid: false,
        error: 'Missing X-Trakteer-Signature header',
      };
    }

    const bodyStr = typeof body === 'string' ? body : body.toString('utf-8');
    const computed = this.computeHmacSha256(bodyStr);

    if (!this.compareSignatures(signature, computed)) {
      return {
        isValid: false,
        error: 'Invalid signature',
      };
    }

    return { isValid: true };
  }

  parsePayload(body: unknown): DonationPayload | null {
    let logger: ReturnType<typeof getLogger> | null = null;
    
    try {
      logger = getLogger();
    } catch {
      // Logger not initialized, continue without logging
    }

    // Trakteer webhook payload schema
    const trakteerPayloadSchema = z.object({
      supporter_id: z.string(),
      supporter_name: z.string(),
      amount: z.number().positive(),
      message: z.string().optional().nullable(),
      created_at: z.string(), // ISO 8601 timestamp
    });

    try {
      const payload = trakteerPayloadSchema.parse(body);

      return {
        donorName: payload.supporter_name,
        amount: payload.amount,
        currency: 'IDR', // Trakteer uses IDR
        message: payload.message || undefined,
        timestamp: new Date(payload.created_at).getTime(),
        serviceTransactionId: payload.supporter_id,
        source: 'trakteer',
      };
    } catch (error) {
      if (logger) {
        logger.error(
          'Failed to parse Trakteer webhook payload',
          error instanceof Error ? error : new Error(String(error)),
          { service: 'trakteer' }
        );
      }
      return null;
    }
  }
}

/**
 * Sociabuzz webhook adapter
 * Handles Sociabuzz donation webhooks
 */
export class SociabuzzWebhookAdapter extends WebhookAdapter {
  constructor(secret: string) {
    super('sociabuzz', secret);
  }

  validateSignature(
    body: string | Buffer,
    signature: string | null
  ): WebhookValidationResult {
    if (!signature) {
      return {
        isValid: false,
        error: 'Missing X-Sociabuzz-Signature header',
      };
    }

    const bodyStr = typeof body === 'string' ? body : body.toString('utf-8');
    const computed = this.computeHmacSha256(bodyStr);

    if (!this.compareSignatures(signature, computed)) {
      return {
        isValid: false,
        error: 'Invalid signature',
      };
    }

    return { isValid: true };
  }

  parsePayload(body: unknown): DonationPayload | null {
    let logger: ReturnType<typeof getLogger> | null = null;
    
    try {
      logger = getLogger();
    } catch {
      // Logger not initialized, continue without logging
    }

    // Sociabuzz webhook payload schema
    const sociabuzzPayloadSchema = z.object({
      transaction_id: z.string(),
      supporter_name: z.string(),
      amount: z.number().positive(),
      note: z.string().optional().nullable(),
      timestamp: z.number().int().nonnegative(),
    });

    try {
      const payload = sociabuzzPayloadSchema.parse(body);

      return {
        donorName: payload.supporter_name,
        amount: payload.amount,
        currency: 'IDR', // Sociabuzz uses IDR
        message: payload.note || undefined,
        timestamp: payload.timestamp * 1000, // Convert from seconds to ms
        serviceTransactionId: payload.transaction_id,
        source: 'sociabuzz',
      };
    } catch (error) {
      if (logger) {
        logger.error(
          'Failed to parse Sociabuzz webhook payload',
          error instanceof Error ? error : new Error(String(error)),
          { service: 'sociabuzz' }
        );
      }
      return null;
    }
  }
}
