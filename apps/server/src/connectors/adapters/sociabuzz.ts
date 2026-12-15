import { SociabuzzWebhookAdapter } from './webhook';

/**
 * Sociabuzz adapter
 * 
 * Service: Sociabuzz (https://sociabuzz.com)
 * Purpose: Handle Sociabuzz donation webhooks
 * 
 * Configuration:
 * - Requires SOCIABUZZ_SECRET environment variable for webhook signature validation
 * 
 * Webhook Payload Structure:
 * {
 *   "transaction_id": "txn_id",
 *   "supporter_name": "John Doe",
 *   "amount": 50000,
 *   "note": "Great stream!",
 *   "timestamp": 1705316400
 * }
 */

export { SociabuzzWebhookAdapter };

/**
 * Create a Sociabuzz webhook adapter instance
 */
export function createSociabuzzAdapter(secret: string): SociabuzzWebhookAdapter {
  return new SociabuzzWebhookAdapter(secret);
}
