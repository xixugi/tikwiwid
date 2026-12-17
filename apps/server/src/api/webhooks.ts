import { randomUUID } from 'node:crypto';
import { FastifyRequest, FastifyReply } from 'fastify';
import { z } from 'zod';
import {
  createSaweriaAdapter,
  createTrakteerAdapter,
  createSociabuzzAdapter,
} from '../connectors';
import { getLogger, ValidationError } from '../lib';
import type { DonationPayload } from '../connectors/adapters/webhook';

/**
 * Handle Saweria webhook
 */
export async function handleSaweriaWebhook(
  request: FastifyRequest,
  reply: FastifyReply,
  secret: string | undefined,
  eventBus: any
): Promise<void> {
  const logger = getLogger();
  const requestId = (request as any).requestId;

  if (!secret) {
    logger.warn('Saweria webhook received but SAWERIA_SECRET not configured', {
      requestId,
      service: 'saweria',
    });
    return reply.code(503).send({
      error: 'Service not configured',
      message: 'SAWERIA_SECRET environment variable is not set',
    });
  }

  try {
    // Use raw body for signature verification to avoid JSON serialization mismatches
    // The raw body is captured by the webhookRawBodyPlugin before JSON parsing
    const rawBody = (request as any).rawBody || (typeof request.body === 'string' 
      ? request.body 
      : JSON.stringify(request.body));
    
    const signature = request.headers['x-saweria-signature'] as string | undefined;

    // Create adapter and validate
    const adapter = createSaweriaAdapter(secret);
    const validation = adapter.validateSignature(rawBody, signature ?? null);

    if (!validation.isValid) {
      logger.warn('Invalid Saweria webhook signature', {
        requestId,
        service: 'saweria',
        error: validation.error,
      });
      return reply.code(401).send({
        error: 'Unauthorized',
        message: 'Invalid webhook signature',
      });
    }

    // Parse payload
    const donation = adapter.parsePayload(request.body);
    if (!donation) {
      logger.warn('Failed to parse Saweria webhook payload', {
        requestId,
        service: 'saweria',
      });
      return reply.code(400).send({
        error: 'Bad request',
        message: 'Invalid or malformed payload',
      });
    }

    // Normalize to AppEvent
    const event = normalizeDonationToEvent(donation);

    // Insert into database and publish
    // Check for duplicate before inserting
    try {
      await eventBus.publish(event);
    } catch (dbError) {
      const errorMsg = (dbError as any)?.message || '';
      if (errorMsg.includes('Duplicate event')) {
        // Webhook was retried - this is not an error
        logger.info('Saweria donation already processed (retried webhook)', {
          requestId,
          service: 'saweria',
          transactionId: donation.serviceTransactionId,
        });
        return reply.code(200).send({
          success: true,
          message: 'Webhook already processed (idempotent)',
          eventId: event.id,
        });
      }
      throw dbError;
    }

    logger.info('Saweria donation processed', {
      requestId,
      service: 'saweria',
      donorName: donation.donorName,
      amount: donation.amount,
      transactionId: donation.serviceTransactionId,
    });

    return reply.code(200).send({
      success: true,
      message: 'Webhook processed successfully',
      eventId: event.id,
    });
  } catch (error) {
    logger.error(
      'Error processing Saweria webhook',
      error instanceof Error ? error : new Error(String(error)),
      {
        requestId,
        service: 'saweria',
      }
    );

    return reply.code(500).send({
      error: 'Internal server error',
      message: 'Failed to process webhook',
    });
  }
}

/**
 * Handle Trakteer webhook
 */
export async function handleTrakteerWebhook(
  request: FastifyRequest,
  reply: FastifyReply,
  secret: string | undefined,
  eventBus: any
): Promise<void> {
  const logger = getLogger();
  const requestId = (request as any).requestId;

  if (!secret) {
    logger.warn('Trakteer webhook received but TRAKTEER_SECRET not configured', {
      requestId,
      service: 'trakteer',
    });
    return reply.code(503).send({
      error: 'Service not configured',
      message: 'TRAKTEER_SECRET environment variable is not set',
    });
  }

  try {
    // Use raw body for signature verification to avoid JSON serialization mismatches
    // The raw body is captured by the webhookRawBodyPlugin before JSON parsing
    const rawBody = (request as any).rawBody || (typeof request.body === 'string' 
      ? request.body 
      : JSON.stringify(request.body));
    
    const signature = request.headers['x-trakteer-signature'] as string | undefined;

    // Create adapter and validate
    const adapter = createTrakteerAdapter(secret);
    const validation = adapter.validateSignature(rawBody, signature ?? null);

    if (!validation.isValid) {
      logger.warn('Invalid Trakteer webhook signature', {
        requestId,
        service: 'trakteer',
        error: validation.error,
      });
      return reply.code(401).send({
        error: 'Unauthorized',
        message: 'Invalid webhook signature',
      });
    }

    // Parse payload
    const donation = adapter.parsePayload(request.body);
    if (!donation) {
      logger.warn('Failed to parse Trakteer webhook payload', {
        requestId,
        service: 'trakteer',
      });
      return reply.code(400).send({
        error: 'Bad request',
        message: 'Invalid or malformed payload',
      });
    }

    // Normalize to AppEvent
    const event = normalizeDonationToEvent(donation);

    // Insert into database and publish
    // Check for duplicate before inserting
    try {
      await eventBus.publish(event);
    } catch (dbError) {
      const errorMsg = (dbError as any)?.message || '';
      if (errorMsg.includes('Duplicate event')) {
        // Webhook was retried - this is not an error
        logger.info('Trakteer donation already processed (retried webhook)', {
          requestId,
          service: 'trakteer',
          transactionId: donation.serviceTransactionId,
        });
        return reply.code(200).send({
          success: true,
          message: 'Webhook already processed (idempotent)',
          eventId: event.id,
        });
      }
      throw dbError;
    }

    logger.info('Trakteer donation processed', {
      requestId,
      service: 'trakteer',
      donorName: donation.donorName,
      amount: donation.amount,
      transactionId: donation.serviceTransactionId,
    });

    return reply.code(200).send({
      success: true,
      message: 'Webhook processed successfully',
      eventId: event.id,
    });
  } catch (error) {
    logger.error(
      'Error processing Trakteer webhook',
      error instanceof Error ? error : new Error(String(error)),
      {
        requestId,
        service: 'trakteer',
      }
    );

    return reply.code(500).send({
      error: 'Internal server error',
      message: 'Failed to process webhook',
    });
  }
}

/**
 * Handle Sociabuzz webhook
 */
export async function handleSociabuzzWebhook(
  request: FastifyRequest,
  reply: FastifyReply,
  secret: string | undefined,
  eventBus: any
): Promise<void> {
  const logger = getLogger();
  const requestId = (request as any).requestId;

  if (!secret) {
    logger.warn('Sociabuzz webhook received but SOCIABUZZ_SECRET not configured', {
      requestId,
      service: 'sociabuzz',
    });
    return reply.code(503).send({
      error: 'Service not configured',
      message: 'SOCIABUZZ_SECRET environment variable is not set',
    });
  }

  try {
    // Use raw body for signature verification to avoid JSON serialization mismatches
    // The raw body is captured by the webhookRawBodyPlugin before JSON parsing
    const rawBody = (request as any).rawBody || (typeof request.body === 'string' 
      ? request.body 
      : JSON.stringify(request.body));
    
    const signature = request.headers['x-sociabuzz-signature'] as string | undefined;

    // Create adapter and validate
    const adapter = createSociabuzzAdapter(secret);
    const validation = adapter.validateSignature(rawBody, signature ?? null);

    if (!validation.isValid) {
      logger.warn('Invalid Sociabuzz webhook signature', {
        requestId,
        service: 'sociabuzz',
        error: validation.error,
      });
      return reply.code(401).send({
        error: 'Unauthorized',
        message: 'Invalid webhook signature',
      });
    }

    // Parse payload
    const donation = adapter.parsePayload(request.body);
    if (!donation) {
      logger.warn('Failed to parse Sociabuzz webhook payload', {
        requestId,
        service: 'sociabuzz',
      });
      return reply.code(400).send({
        error: 'Bad request',
        message: 'Invalid or malformed payload',
      });
    }

    // Normalize to AppEvent
    const event = normalizeDonationToEvent(donation);

    // Insert into database and publish
    // Check for duplicate before inserting
    try {
      await eventBus.publish(event);
    } catch (dbError) {
      const errorMsg = (dbError as any)?.message || '';
      if (errorMsg.includes('Duplicate event')) {
        // Webhook was retried - this is not an error
        logger.info('Sociabuzz donation already processed (retried webhook)', {
          requestId,
          service: 'sociabuzz',
          transactionId: donation.serviceTransactionId,
        });
        return reply.code(200).send({
          success: true,
          message: 'Webhook already processed (idempotent)',
          eventId: event.id,
        });
      }
      throw dbError;
    }

    logger.info('Sociabuzz donation processed', {
      requestId,
      service: 'sociabuzz',
      donorName: donation.donorName,
      amount: donation.amount,
      transactionId: donation.serviceTransactionId,
    });

    return reply.code(200).send({
      success: true,
      message: 'Webhook processed successfully',
      eventId: event.id,
    });
  } catch (error) {
    logger.error(
      'Error processing Sociabuzz webhook',
      error instanceof Error ? error : new Error(String(error)),
      {
        requestId,
        service: 'sociabuzz',
      }
    );

    return reply.code(500).send({
      error: 'Internal server error',
      message: 'Failed to process webhook',
    });
  }
}

/**
 * Normalize DonationPayload to AppEvent donation event
 */
function normalizeDonationToEvent(
  donation: DonationPayload
): {
  id: string;
  source: 'saweria' | 'trakteer' | 'sociabuzz';
  timestamp: number;
  type: 'donation';
  amount: number;
  currency: string;
  message?: string;
  donorName: string;
  raw?: Record<string, unknown>;
  serviceTransactionId?: string;
} {
  return {
    id: randomUUID(),
    source: donation.source,
    timestamp: donation.timestamp,
    type: 'donation' as const,
    amount: donation.amount,
    currency: donation.currency,
    message: donation.message,
    donorName: donation.donorName,
    serviceTransactionId: donation.serviceTransactionId,
    raw: {
      serviceTransactionId: donation.serviceTransactionId,
    },
  };
}
