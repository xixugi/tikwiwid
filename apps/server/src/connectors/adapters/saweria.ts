import { SaweriaWebhookAdapter } from './webhook';

// Legacy HMAC relay. See docs/DONATIONS.md for provider authentication.
export { SaweriaWebhookAdapter };

/**
 * Create a Saweria webhook adapter instance
 */
export function createSaweriaAdapter(secret: string): SaweriaWebhookAdapter {
  return new SaweriaWebhookAdapter(secret);
}
