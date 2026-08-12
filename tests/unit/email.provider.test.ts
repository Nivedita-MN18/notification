import { describe, it, expect, beforeEach } from 'vitest';
import { MockEmailProvider } from '../../src/services/email.provider.js';

describe('MockEmailProvider', () => {
  let provider: MockEmailProvider;

  beforeEach(() => {
    provider = new MockEmailProvider();
  });

  it('sends email successfully when shouldFail is false', async () => {
    const payload = { to: 'user@example.com', subject: 'Test', body: 'Hello world' };
    const result = await provider.sendEmail(payload);

    expect(result.success).toBe(true);
    expect(result.messageId).toBeDefined();
    expect(provider.getSentEmails()).toHaveLength(1);
    expect(provider.getSentEmails()[0]).toEqual(payload);
  });

  it('returns failure result when shouldFail is true', async () => {
    provider.setShouldFail(true);
    const payload = { to: 'user@example.com', subject: 'Test', body: 'Hello world' };
    const result = await provider.sendEmail(payload);

    expect(result.success).toBe(false);
    expect(result.error).toContain('simulated failure');
  });
});
