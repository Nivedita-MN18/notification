import { Channel } from 'amqplib';
import { QUEUE_CONFIG } from './connection.js';

export interface NotificationJobPayload {
  notificationId: string;
  recipient: string;
  templateId: string;
  templateData: Record<string, unknown>;
  createdAt: string;
}

export class NotificationProducer {
  constructor(private readonly getChannel: () => Channel) {}

  async publishNotificationJob(payload: NotificationJobPayload): Promise<boolean> {
    const channel = this.getChannel();
    const content = Buffer.from(JSON.stringify(payload));

    // Publish persistent message to durable exchange
    const published = channel.publish(
      QUEUE_CONFIG.EXCHANGE_NAME,
      QUEUE_CONFIG.ROUTING_KEY,
      content,
      {
        persistent: true, // deliveryMode: 2
        contentType: 'application/json',
        timestamp: Date.now(),
      }
    );

    if (!published) {
      throw new Error(`Failed to publish message for notification ${payload.notificationId}`);
    }

    return published;
  }
}
