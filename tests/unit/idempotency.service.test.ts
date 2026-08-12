import { describe, it, expect, vi } from 'vitest';
import { IdempotencyService } from '../../src/services/idempotency.service.js';

describe('IdempotencyService', () => {
  it('generates consistent sha256 key', () => {
    const service = new IdempotencyService();
    const key1 = service.generateKey('evt_1', 'WELCOME', 'EMAIL');
    const key2 = service.generateKey('evt_1', 'WELCOME', 'EMAIL');
    expect(key1).toBe(key2);
    expect(key1.length).toBe(64);
  });

  it('detects duplicate event key from Redis fast-path', async () => {
    const mockRedis = {
      get: vi.fn().mockResolvedValue('notif-123'),
      set: vi.fn().mockResolvedValue('OK'),
    } as any;

    const service = new IdempotencyService(mockRedis, {} as any);
    const key = service.generateKey('evt_1', 'WELCOME', 'EMAIL');

    const result = await service.checkAndLock(key);
    expect(result.isDuplicate).toBe(true);
    expect(result.existingNotificationId).toBe('notif-123');
  });
});
