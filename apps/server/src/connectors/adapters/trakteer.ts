import { TrakteerWebhookAdapter } from './webhook';

// Legacy HMAC relay. See docs/DONATIONS.md for provider authentication.
export { TrakteerWebhookAdapter };

/**
 * Create a Trakteer webhook adapter instance
 */
export function createTrakteerAdapter(secret: string): TrakteerWebhookAdapter {
  return new TrakteerWebhookAdapter(secret);
}
