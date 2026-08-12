import { describe, it, expect, vi } from 'vitest';
import { Channel, ConsumeMessage } from 'amqplib';
import { NotificationConsumer } from '../../src/queue/consumer.js';
import { QUEUE_CONFIG } from '../../src/queue/connection.js';

describe('NotificationConsumer', () => {
  it('configures prefetch, subscribes to queue, and issues ack on successful job handler execution', async () => {
    let messageCallback: ((msg: ConsumeMessage | null) => Promise<void>) | null = null;

    const mockPrefetch = vi.fn().mockResolvedValue(undefined);
    const mockAck = vi.fn();
    const mockNack = vi.fn();
    const mockConsume = vi.fn().mockImplementation((queue, cb) => {
      messageCallback = cb;
      return Promise.resolve({ consumerTag: 'tag-123' });
    });

    const mockChannel = {
      prefetch: mockPrefetch,
      consume: mockConsume,
      ack: mockAck,
      nack: mockNack,
    } as unknown as Channel;

    const consumer = new NotificationConsumer(() => mockChannel, 5);
    const handler = vi.fn().mockResolvedValue(undefined);

    await consumer.startConsuming(handler);

    expect(mockPrefetch).toHaveBeenCalledWith(5);
    expect(mockConsume).toHaveBeenCalledWith(
      QUEUE_CONFIG.QUEUE_NAME,
      expect.any(Function),
      { noAck: false }
    );

    // Simulate incoming message from RabbitMQ
    const mockMsg: ConsumeMessage = {
      content: Buffer.from(
        JSON.stringify({
          notificationId: 'job-1',
          recipient: 'bob@example.com',
          templateId: 'welcome_email',
          templateData: {},
          createdAt: new Date().toISOString(),
        })
      ),
      fields: {} as any,
      properties: {} as any,
    };

    expect(messageCallback).not.toBeNull();
    await messageCallback!(mockMsg);

    expect(handler).toHaveBeenCalledWith(
      expect.objectContaining({ notificationId: 'job-1', recipient: 'bob@example.com' })
    );
    expect(mockAck).toHaveBeenCalledWith(mockMsg);
    expect(mockNack).not.toHaveBeenCalled();
  });

  it('issues nack with requeue=true on job processing error', async () => {
    let messageCallback: ((msg: ConsumeMessage | null) => Promise<void>) | null = null;

    const mockAck = vi.fn();
    const mockNack = vi.fn();
    const mockChannel = {
      prefetch: vi.fn().mockResolvedValue(undefined),
      consume: vi.fn().mockImplementation((queue, cb) => {
        messageCallback = cb;
        return Promise.resolve({ consumerTag: 'tag-456' });
      }),
      ack: mockAck,
      nack: mockNack,
    } as unknown as Channel;

    const consumer = new NotificationConsumer(() => mockChannel, 10);
    const handler = vi.fn().mockRejectedValue(new Error('Provider timeout'));

    await consumer.startConsuming(handler);

    const mockMsg: ConsumeMessage = {
      content: Buffer.from(
        JSON.stringify({
          notificationId: 'job-2',
          recipient: 'error@example.com',
          templateId: 'welcome_email',
          templateData: {},
          createdAt: new Date().toISOString(),
        })
      ),
      fields: {} as any,
      properties: {} as any,
    };

    await messageCallback!(mockMsg);

    expect(handler).toHaveBeenCalled();
    expect(mockAck).not.toHaveBeenCalled();
    expect(mockNack).toHaveBeenCalledWith(mockMsg, false, true);
  });
});
