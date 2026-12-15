import { SaweriaWebhookAdapter } from './webhook';

/**
 * Saweria adapter
 * 
 * Service: Saweria (https://saweria.co)
 * Purpose: Handle Saweria donation webhooks
 * 
 * Configuration:
 * - Requires SAWERIA_SECRET environment variable for webhook signature validation
 * 
 * Webhook Payload Structure:
 * {
 *   "id": "transaction_id",
 *   "amount": 50000,
 *   "currency": "IDR",
 *   "donor_name": "John Doe",
 *   "message": "Great stream!",
 *   "created_at": "2024-01-15T10:30:00Z"
 * }
 */

export { SaweriaWebhookAdapter };

/**
 * Create a Saweria webhook adapter instance
 */
export function createSaweriaAdapter(secret: string): SaweriaWebhookAdapter {
  return new SaweriaWebhookAdapter(secret);
}
