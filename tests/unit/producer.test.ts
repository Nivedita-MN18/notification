import { describe, it, expect, vi } from 'vitest';
import { Channel } from 'amqplib';
import { NotificationProducer, NotificationJobPayload } from '../../src/queue/producer.js';
import { QUEUE_CONFIG } from '../../src/queue/connection.js';

describe('NotificationProducer', () => {
  it('publishes notification job payload as persistent message', async () => {
    const mockPublish = vi.fn().mockReturnValue(true);
    const mockChannel = {
      publish: mockPublish,
    } as unknown as Channel;

    const producer = new NotificationProducer(() => mockChannel);

    const payload: NotificationJobPayload = {
      notificationId: '123e4567-e89b-12d3-a456-426614174000',
      recipient: 'test@example.com',
      templateId: 'welcome_email',
      templateData: { name: 'Alice' },
      createdAt: new Date().toISOString(),
    };

    const result = await producer.publishNotificationJob(payload);

    expect(result).toBe(true);
    expect(mockPublish).toHaveBeenCalledTimes(1);
    expect(mockPublish).toHaveBeenCalledWith(
      QUEUE_CONFIG.EXCHANGE_NAME,
      QUEUE_CONFIG.ROUTING_KEY,
      expect.any(Buffer),
      expect.objectContaining({
        persistent: true,
        contentType: 'application/json',
      })
    );

    const publishedBuffer = mockPublish.mock.calls[0][2];
    const parsedPayload = JSON.parse(publishedBuffer.toString());
    expect(parsedPayload).toEqual(payload);
  });

  it('throws an error if publish returns false', async () => {
    const mockPublish = vi.fn().mockReturnValue(false);
    const mockChannel = {
      publish: mockPublish,
    } as unknown as Channel;

    const producer = new NotificationProducer(() => mockChannel);

    const payload: NotificationJobPayload = {
      notificationId: 'fail-id',
      recipient: 'test@example.com',
      templateId: 'welcome_email',
      templateData: {},
      createdAt: new Date().toISOString(),
    };

    await expect(producer.publishNotificationJob(payload)).rejects.toThrow(
      'Failed to publish message for notification fail-id'
    );
  });
});
