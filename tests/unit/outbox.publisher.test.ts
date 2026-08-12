import { describe, it, expect, vi } from 'vitest';
import { OutboxPublisher } from '../../src/queue/outbox.publisher.js';
import { NotificationProducer } from '../../src/queue/producer.js';

describe('OutboxPublisher', () => {
  it('polls pending outbox events, publishes to RabbitMQ, and updates status to PUBLISHED', async () => {
    const mockProducer = {
      publishNotificationJob: vi.fn().mockResolvedValue(true),
    } as unknown as NotificationProducer;

    const mockEvents = [
      {
        id: 'outbox-1',
        aggregateId: 'notif-1',
        payload: {
          notificationId: 'notif-1',
          recipient: 'outbox@example.com',
          templateId: 'welcome_email',
          templateData: { name: 'Eve' },
        },
      },
    ];

    const mockUpdate = vi.fn().mockReturnValue({
      set: vi.fn().mockReturnValue({
        where: vi.fn().mockResolvedValue(undefined),
      }),
    });

    const mockDb = {
      execute: vi.fn().mockResolvedValue({ rows: mockEvents }),
      update: mockUpdate,
    } as any;

    const publisher = new OutboxPublisher(mockProducer, mockDb);
    const count = await publisher.processPendingEvents();

    expect(count).toBe(1);
    expect(mockProducer.publishNotificationJob).toHaveBeenCalledWith(
      expect.objectContaining({ notificationId: 'notif-1', recipient: 'outbox@example.com' })
    );
    expect(mockUpdate).toHaveBeenCalled();
  });
});
