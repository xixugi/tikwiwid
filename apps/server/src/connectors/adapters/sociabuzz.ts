import { SociabuzzWebhookAdapter } from './webhook';

// Legacy HMAC relay. See docs/DONATIONS.md for provider authentication.
export { SociabuzzWebhookAdapter };

/**
 * Create a Sociabuzz webhook adapter instance
 */
export function createSociabuzzAdapter(secret: string): SociabuzzWebhookAdapter {
  return new SociabuzzWebhookAdapter(secret);
}
