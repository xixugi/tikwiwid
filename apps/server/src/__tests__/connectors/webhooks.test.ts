import { describe, it, expect, beforeEach } from 'vitest';
import { createHmac } from 'node:crypto';
import {
  SaweriaWebhookAdapter,
  TrakteerWebhookAdapter,
  SociabuzzWebhookAdapter,
  type DonationPayload,
} from '../../connectors/adapters/webhook';

describe('Webhook Adapters', () => {
  const testSecret = 'test_secret_key_123';

  describe('SaweriaWebhookAdapter', () => {
    let adapter: SaweriaWebhookAdapter;

    beforeEach(() => {
      adapter = new SaweriaWebhookAdapter(testSecret);
    });

    it('should validate correct signature', () => {
      const payload = {
        id: 'txn_123',
        amount: 50000,
        currency: 'IDR',
        donor_name: 'John Doe',
        message: 'Great stream!',
        created_at: '2024-01-15T10:30:00Z',
      };

      const bodyStr = JSON.stringify(payload);
      const hmac = createHmac('sha256', testSecret);
      hmac.update(bodyStr);
      const signature = hmac.digest('hex');

      const result = adapter.validateSignature(bodyStr, signature);
      expect(result.isValid).toBe(true);
    });

    it('should reject invalid signature', () => {
      const bodyStr = JSON.stringify({ test: 'data' });
      const result = adapter.validateSignature(bodyStr, 'invalid_signature');

      expect(result.isValid).toBe(false);
      expect(result.error).toBeDefined();
    });

    it('should reject missing signature', () => {
      const bodyStr = JSON.stringify({ test: 'data' });
      const result = adapter.validateSignature(bodyStr, null);

      expect(result.isValid).toBe(false);
      expect(result.error).toContain('Missing');
    });

    it('should parse valid Saweria payload', () => {
      const payload = {
        id: 'txn_123',
        amount: 50000,
        currency: 'IDR',
        donor_name: 'John Doe',
        message: 'Great stream!',
        created_at: '2024-01-15T10:30:00Z',
      };

      const donation = adapter.parsePayload(payload);

      expect(donation).not.toBeNull();
      expect(donation?.donorName).toBe('John Doe');
      expect(donation?.amount).toBe(50000);
      expect(donation?.currency).toBe('IDR');
      expect(donation?.message).toBe('Great stream!');
      expect(donation?.source).toBe('saweria');
      expect(donation?.serviceTransactionId).toBe('txn_123');
    });

    it('should handle null message', () => {
      const payload = {
        id: 'txn_123',
        amount: 50000,
        currency: 'IDR',
        donor_name: 'John Doe',
        message: null,
        created_at: '2024-01-15T10:30:00Z',
      };

      const donation = adapter.parsePayload(payload);

      expect(donation).not.toBeNull();
      expect(donation?.message).toBeUndefined();
    });

    it('should reject invalid payload', () => {
      const payload = {
        id: 'txn_123',
        // Missing required fields
      };

      const donation = adapter.parsePayload(payload);
      expect(donation).toBeNull();
    });
  });

  describe('TrakteerWebhookAdapter', () => {
    let adapter: TrakteerWebhookAdapter;

    beforeEach(() => {
      adapter = new TrakteerWebhookAdapter(testSecret);
    });

    it('should parse valid Trakteer payload', () => {
      const payload = {
        transaction_id: 'tip_456',
        supporter_id: 'user_456',
        supporter_name: 'Jane Smith',
        amount: 100000,
        message: 'Love your content!',
        created_at: '2024-01-15T11:30:00Z',
      };

      const donation = adapter.parsePayload(payload);

      expect(donation).not.toBeNull();
      expect(donation?.donorName).toBe('Jane Smith');
      expect(donation?.amount).toBe(100000);
      expect(donation?.currency).toBe('IDR');
      expect(donation?.message).toBe('Love your content!');
      expect(donation?.source).toBe('trakteer');
      expect(donation?.serviceTransactionId).toBe('tip_456');
    });

    it('should validate Trakteer signature', () => {
      const payload = {
        transaction_id: 'tip_456',
        supporter_id: 'user_456',
        supporter_name: 'Jane Smith',
        amount: 100000,
        message: null,
        created_at: '2024-01-15T11:30:00Z',
      };

      const bodyStr = JSON.stringify(payload);
      const hmac = createHmac('sha256', testSecret);
      hmac.update(bodyStr);
      const signature = hmac.digest('hex');

      const result = adapter.validateSignature(bodyStr, signature);
      expect(result.isValid).toBe(true);
    });
  });

  describe('SociabuzzWebhookAdapter', () => {
    let adapter: SociabuzzWebhookAdapter;

    beforeEach(() => {
      adapter = new SociabuzzWebhookAdapter(testSecret);
    });

    it('should parse valid Sociabuzz payload', () => {
      const timestamp = Math.floor(Date.now() / 1000);
      const payload = {
        transaction_id: 'txn_789',
        supporter_name: 'Alice Johnson',
        amount: 75000,
        note: 'Amazing stream!',
        timestamp,
      };

      const donation = adapter.parsePayload(payload);

      expect(donation).not.toBeNull();
      expect(donation?.donorName).toBe('Alice Johnson');
      expect(donation?.amount).toBe(75000);
      expect(donation?.currency).toBe('IDR');
      expect(donation?.message).toBe('Amazing stream!');
      expect(donation?.source).toBe('sociabuzz');
      expect(donation?.serviceTransactionId).toBe('txn_789');
      expect(donation?.timestamp).toBe(timestamp * 1000); // Should be ms
    });

    it('should validate Sociabuzz signature', () => {
      const payload = {
        transaction_id: 'txn_789',
        supporter_name: 'Alice Johnson',
        amount: 75000,
        note: null,
        timestamp: 1705316400,
      };

      const bodyStr = JSON.stringify(payload);
      const hmac = createHmac('sha256', testSecret);
      hmac.update(bodyStr);
      const signature = hmac.digest('hex');

      const result = adapter.validateSignature(bodyStr, signature);
      expect(result.isValid).toBe(true);
    });

    it('should handle missing note field', () => {
      const payload = {
        transaction_id: 'txn_789',
        supporter_name: 'Alice Johnson',
        amount: 75000,
        timestamp: 1705316400,
      };

      const donation = adapter.parsePayload(payload);

      expect(donation).not.toBeNull();
      expect(donation?.message).toBeUndefined();
    });
  });

  describe('Cross-adapter consistency', () => {
    it('all adapters should use same service name format', () => {
      const saweria = new SaweriaWebhookAdapter(testSecret);
      const trakteer = new TrakteerWebhookAdapter(testSecret);
      const sociabuzz = new SociabuzzWebhookAdapter(testSecret);

      expect(saweria.getServiceName()).toBe('saweria');
      expect(trakteer.getServiceName()).toBe('trakteer');
      expect(sociabuzz.getServiceName()).toBe('sociabuzz');
    });

    it('all adapters should normalize to DonationPayload', () => {
      const saweriaPayload = {
        id: 'txn_123',
        amount: 50000,
        currency: 'IDR',
        donor_name: 'John Doe',
        message: 'Great!',
        created_at: '2024-01-15T10:30:00Z',
      };

      const trakteerPayload = {
        transaction_id: 'tip_456',
        supporter_id: 'user_456',
        supporter_name: 'John Doe',
        amount: 50000,
        message: 'Great!',
        created_at: '2024-01-15T10:30:00Z',
      };

      const sociabuzzPayload = {
        transaction_id: 'txn_789',
        supporter_name: 'John Doe',
        amount: 50000,
        note: 'Great!',
        timestamp: 1705316400,
      };

      const saweria = new SaweriaWebhookAdapter(testSecret);
      const trakteer = new TrakteerWebhookAdapter(testSecret);
      const sociabuzz = new SociabuzzWebhookAdapter(testSecret);

      const saweriaResult = saweria.parsePayload(saweriaPayload);
      const trakteerResult = trakteer.parsePayload(trakteerPayload);
      const sociabuzzResult = sociabuzz.parsePayload(sociabuzzPayload);

      // All should normalize amount correctly
      expect(saweriaResult?.amount).toBe(50000);
      expect(trakteerResult?.amount).toBe(50000);
      expect(sociabuzzResult?.amount).toBe(50000);

      // All should have IDR currency
      expect(saweriaResult?.currency).toBe('IDR');
      expect(trakteerResult?.currency).toBe('IDR');
      expect(sociabuzzResult?.currency).toBe('IDR');

      // All should normalize donor name
      expect(saweriaResult?.donorName).toBe('John Doe');
      expect(trakteerResult?.donorName).toBe('John Doe');
      expect(sociabuzzResult?.donorName).toBe('John Doe');
    });
  });
});
