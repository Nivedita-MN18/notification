import { Channel, ConsumeMessage } from 'amqplib';
import { QUEUE_CONFIG } from './connection.js';
import { NotificationJobPayload } from './producer.js';

export type JobHandler = (payload: NotificationJobPayload) => Promise<void>;

export class NotificationConsumer {
  private isConsuming = false;
  private consumerTag: string | null = null;

  constructor(
    private readonly getChannel: () => Channel,
    private readonly prefetchCount = 10
  ) {}

  async startConsuming(handler: JobHandler): Promise<void> {
    if (this.isConsuming) {
      return;
    }

    const channel = this.getChannel();
    await channel.prefetch(this.prefetchCount);

    const res = await channel.consume(
      QUEUE_CONFIG.QUEUE_NAME,
      async (msg: ConsumeMessage | null) => {
        if (!msg) {
          return;
        }

        try {
          const payload: NotificationJobPayload = JSON.parse(msg.content.toString());
          await handler(payload);
          channel.ack(msg);
        } catch (error) {
          console.error('[NotificationConsumer] Job execution failed:', error);
          // Requeue transient errors (or drop if unparseable)
          const isParseError = error instanceof SyntaxError;
          channel.nack(msg, false, !isParseError);
        }
      },
      { noAck: false } // Manual acknowledgment enabled
    );

    this.consumerTag = res.consumerTag;
    this.isConsuming = true;
  }

  async stopConsuming(): Promise<void> {
    if (!this.isConsuming || !this.consumerTag) {
      return;
    }

    const channel = this.getChannel();
    await channel.cancel(this.consumerTag);
    this.isConsuming = false;
    this.consumerTag = null;
  }
}
