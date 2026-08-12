import amqp, { ChannelModel, Channel } from 'amqplib';

export const QUEUE_CONFIG = {
  EXCHANGE_NAME: 'notification_events',
  EXCHANGE_TYPE: 'direct',
  QUEUE_NAME: 'notifications_queue',
  ROUTING_KEY: 'notification.send',
};

export class RabbitMQManager {
  private connection: ChannelModel | null = null;
  private channel: Channel | null = null;

  constructor(private readonly url: string) {}

  async connect(): Promise<void> {
    if (this.connection && this.channel) {
      return;
    }

    this.connection = await amqp.connect(this.url);
    this.channel = await this.connection.createChannel();

    // Assert durable exchange
    await this.channel.assertExchange(
      QUEUE_CONFIG.EXCHANGE_NAME,
      QUEUE_CONFIG.EXCHANGE_TYPE,
      { durable: true }
    );

    // Assert durable queue
    await this.channel.assertQueue(QUEUE_CONFIG.QUEUE_NAME, {
      durable: true,
    });

    // Bind queue to exchange
    await this.channel.bindQueue(
      QUEUE_CONFIG.QUEUE_NAME,
      QUEUE_CONFIG.EXCHANGE_NAME,
      QUEUE_CONFIG.ROUTING_KEY
    );
  }

  getChannel(): Channel {
    if (!this.channel) {
      throw new Error('RabbitMQ channel is not initialized. Call connect() first.');
    }
    return this.channel;
  }

  async close(): Promise<void> {
    if (this.channel) {
      await this.channel.close();
      this.channel = null;
    }
    if (this.connection) {
      await this.connection.close();
      this.connection = null;
    }
  }
}
