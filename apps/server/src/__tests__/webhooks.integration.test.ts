/**
 * Integration tests for webhook endpoints
 * Verifies signature validation, payload parsing, and idempotency
 */

import { describe, it, expect, beforeAll, afterAll } from 'bun:test';
import { randomUUID } from 'node:crypto';
import { createHmac } from 'node:crypto';

// Note: These are integration test examples that would work with a running server
// For CI/CD environments, start the server on a test port and run these

describe('Webhook Endpoints Integration', () => {
  const BASE_URL = 'http://localhost:3000';
  const SAWERIA_SECRET = process.env.SAWERIA_SECRET || 'test_saweria_secret';
  const TRAKTEER_SECRET = process.env.TRAKTEER_SECRET || 'test_trakteer_secret';
  const SOCIABUZZ_SECRET = process.env.SOCIABUZZ_SECRET || 'test_sociabuzz_secret';

  describe('Saweria webhook endpoint', () => {
    it('should accept valid donation webhook', async () => {
      const payload = {
        id: `txn_${randomUUID()}`,
        amount: 50000,
        currency: 'IDR',
        donor_name: 'Test Donor',
        message: 'Great stream!',
        created_at: new Date().toISOString(),
      };

      const bodyStr = JSON.stringify(payload);
      const signature = createHmac('sha256', SAWERIA_SECRET)
        .update(bodyStr)
        .digest('hex');

      const response = await fetch(`${BASE_URL}/webhooks/donations/saweria`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Saweria-Signature': signature,
        },
        body: bodyStr,
      });

      expect(response.status).toBe(200);
      const data = await response.json();
      expect(data.success).toBe(true);
      expect(data.eventId).toBeTruthy();
    });

    it('should reject webhook with invalid signature', async () => {
      const payload = {
        id: `txn_${randomUUID()}`,
        amount: 50000,
        currency: 'IDR',
        donor_name: 'Test Donor',
        message: 'Great stream!',
        created_at: new Date().toISOString(),
      };

      const response = await fetch(`${BASE_URL}/webhooks/donations/saweria`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Saweria-Signature': 'invalid_signature_here',
        },
        body: JSON.stringify(payload),
      });

      expect(response.status).toBe(401);
    });

    it('should handle duplicate webhooks idempotently', async () => {
      const donationId = `txn_${randomUUID()}`;
      const payload = {
        id: donationId,
        amount: 100000,
        currency: 'IDR',
        donor_name: 'Repeat Donor',
        message: 'Support!',
        created_at: new Date().toISOString(),
      };

      const bodyStr = JSON.stringify(payload);
      const signature = createHmac('sha256', SAWERIA_SECRET)
        .update(bodyStr)
        .digest('hex');

      const headers = {
        'Content-Type': 'application/json',
        'X-Saweria-Signature': signature,
      };

      // First request
      const response1 = await fetch(`${BASE_URL}/webhooks/donations/saweria`, {
        method: 'POST',
        headers,
        body: bodyStr,
      });

      expect(response1.status).toBe(200);
      const data1 = await response1.json();
      const eventId1 = data1.eventId;

      // Second request (retry/duplicate)
      const response2 = await fetch(`${BASE_URL}/webhooks/donations/saweria`, {
        method: 'POST',
        headers,
        body: bodyStr,
      });

      expect(response2.status).toBe(200);
      const data2 = await response2.json();

      // Both should succeed but be idempotent
      expect(data2.success).toBe(true);
      expect(data2.message).toContain('idempotent');
    });
  });

  describe('Trakteer webhook endpoint', () => {
    it('should accept valid donation webhook', async () => {
      const payload = {
        supporter_id: `user_${randomUUID()}`,
        supporter_name: 'Trakteer Fan',
        amount: 75000,
        message: 'Love it!',
        created_at: new Date().toISOString(),
      };

      const bodyStr = JSON.stringify(payload);
      const signature = createHmac('sha256', TRAKTEER_SECRET)
        .update(bodyStr)
        .digest('hex');

      const response = await fetch(`${BASE_URL}/webhooks/donations/trakteer`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Trakteer-Signature': signature,
        },
        body: bodyStr,
      });

      expect(response.status).toBe(200);
      const data = await response.json();
      expect(data.success).toBe(true);
    });
  });

  describe('Sociabuzz webhook endpoint', () => {
    it('should accept valid donation webhook', async () => {
      const payload = {
        transaction_id: `txn_${randomUUID()}`,
        supporter_name: 'Sociabuzz User',
        amount: 150000,
        note: 'Amazing!',
        timestamp: Math.floor(Date.now() / 1000),
      };

      const bodyStr = JSON.stringify(payload);
      const signature = createHmac('sha256', SOCIABUZZ_SECRET)
        .update(bodyStr)
        .digest('hex');

      const response = await fetch(`${BASE_URL}/webhooks/donations/sociabuzz`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Sociabuzz-Signature': signature,
        },
        body: bodyStr,
      });

      expect(response.status).toBe(200);
      const data = await response.json();
      expect(data.success).toBe(true);
    });
  });

  describe('Event storage verification', () => {
    it('should store donation events in database', async () => {
      const response = await fetch(`${BASE_URL}/api/events?limit=10`);
      expect(response.status).toBe(200);
      const data = await response.json();
      
      expect(Array.isArray(data.events)).toBe(true);
      
      // Find donation events
      const donationEvents = data.events.filter(
        (e: any) => e.type === 'donation'
      );
      expect(donationEvents.length).toBeGreaterThan(0);
      
      // Verify structure
      donationEvents.forEach((event: any) => {
        expect(event.id).toBeTruthy();
        expect(event.source).toMatch(/^(saweria|trakteer|sociabuzz)$/);
        expect(event.amount).toBeGreaterThan(0);
        expect(event.currency).toBe('IDR');
        expect(event.donorName).toBeTruthy();
      });
    });
  });
});
