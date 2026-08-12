import { describe, it, expect, vi } from 'vitest';
import { CircuitBreakerProvider, CircuitState } from '../../src/services/circuit-breaker.js';
import { EmailProvider } from '../../src/services/email.provider.js';

describe('CircuitBreakerProvider', () => {
  it('routes request to primary provider when circuit is CLOSED', async () => {
    const primary = {
      sendEmail: vi.fn().mockResolvedValue({ success: true }),
    } as EmailProvider;
    const secondary = {
      sendEmail: vi.fn().mockResolvedValue({ success: true }),
    } as EmailProvider;

    const cb = new CircuitBreakerProvider(primary, secondary);
    const state = await cb.getState();
    expect(state).toBe(CircuitState.CLOSED);

    const res = await cb.sendEmail({ to: 'a@b.com', subject: 'Hi', body: 'Body' });
    expect(res.success).toBe(true);
    expect(primary.sendEmail).toHaveBeenCalledTimes(1);
    expect(secondary.sendEmail).not.toHaveBeenCalled();
  });

  it('falls back to secondary provider when primary fails repeatedly', async () => {
    const primary = {
      sendEmail: vi.fn().mockResolvedValue({ success: false, error: 'HTTP 500' }),
    } as EmailProvider;
    const secondary = {
      sendEmail: vi.fn().mockResolvedValue({ success: true }),
    } as EmailProvider;

    const cb = new CircuitBreakerProvider(primary, secondary);

    // Cause failures to trigger circuit trip
    await cb.sendEmail({ to: 'a@b.com', subject: 'Hi', body: 'Body' });
    await cb.sendEmail({ to: 'a@b.com', subject: 'Hi', body: 'Body' });
    await cb.sendEmail({ to: 'a@b.com', subject: 'Hi', body: 'Body' });

    expect(secondary.sendEmail).toHaveBeenCalled();
  });
});
