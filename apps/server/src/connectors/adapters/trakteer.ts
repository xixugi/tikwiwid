import { TrakteerWebhookAdapter } from './webhook';

/**
 * Trakteer adapter
 * 
 * Service: Trakteer (https://trakteer.id)
 * Purpose: Handle Trakteer donation webhooks
 * 
 * Configuration:
 * - Requires TRAKTEER_SECRET environment variable for webhook signature validation
 * 
 * Webhook Payload Structure:
 * {
 *   "supporter_id": "user_id",
 *   "supporter_name": "John Doe",
 *   "amount": 50000,
 *   "message": "Great stream!",
 *   "created_at": "2024-01-15T10:30:00Z"
 * }
 */

export { TrakteerWebhookAdapter };

/**
 * Create a Trakteer webhook adapter instance
 */
export function createTrakteerAdapter(secret: string): TrakteerWebhookAdapter {
  return new TrakteerWebhookAdapter(secret);
}
