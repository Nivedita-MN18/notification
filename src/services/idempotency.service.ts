import crypto from 'crypto';
import { Redis } from 'ioredis';
import { eq } from 'drizzle-orm';
import { db as defaultDb } from '../db/index.js';
import { notifications } from '../db/schema.js';

export class IdempotencyService {
  constructor(
    private redisClient?: Redis,
    private database = defaultDb
  ) {}

  generateKey(eventId: string, type: string, channel: string): string {
    const raw = `${eventId}:${type}:${channel}`;
    return crypto.createHash('sha256').update(raw).digest('hex');
  }

  async checkAndLock(key: string, ttlSeconds = 86400): Promise<{ isDuplicate: boolean; existingNotificationId?: string }> {
    // 1. Redis Fast-Path Check
    if (this.redisClient) {
      try {
        const cachedId = await this.redisClient.get(`idempotency:${key}`);
        if (cachedId) {
          return { isDuplicate: true, existingNotificationId: cachedId };
        }
      } catch (err) {
        console.warn('[IdempotencyService] Redis read failed, falling back to Postgres:', err);
      }
    }

    // 2. Postgres Source of Truth Check
    const [existing] = await this.database
      .select()
      .from(notifications)
      .where(eq(notifications.idempotencyKey, key));

    if (existing) {
      // Re-populate Redis cache asynchronously
      if (this.redisClient) {
        this.redisClient.set(`idempotency:${key}`, existing.id, 'EX', ttlSeconds).catch(() => {});
      }
      return { isDuplicate: true, existingNotificationId: existing.id };
    }

    return { isDuplicate: false };
  }

  async recordSuccess(key: string, notificationId: string, ttlSeconds = 86400): Promise<void> {
    if (this.redisClient) {
      try {
        await this.redisClient.set(`idempotency:${key}`, notificationId, 'EX', ttlSeconds);
      } catch (err) {
        console.warn('[IdempotencyService] Redis write failed:', err);
      }
    }
  }
}
