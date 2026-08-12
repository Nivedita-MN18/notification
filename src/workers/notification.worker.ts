import { RabbitMQManager } from '../queue/connection.js';
import { NotificationConsumer } from '../queue/consumer.js';
import { NotificationService } from '../services/notification.service.js';
import { TemplateService } from '../services/template.service.js';
import { MockEmailProvider } from '../services/email.provider.js';
import { env } from '../config/env.js';

export class NotificationWorker {
  private queueManager: RabbitMQManager;
  private consumer: NotificationConsumer | null = null;
  private notificationService: NotificationService;

  constructor(
    queueManager?: RabbitMQManager,
    notificationService?: NotificationService
  ) {
    this.queueManager = queueManager || new RabbitMQManager(env.RABBITMQ_URL);
    this.notificationService =
      notificationService ||
      new NotificationService(new TemplateService(), new MockEmailProvider());
  }

  async start(): Promise<void> {
    await this.queueManager.connect();
    this.consumer = new NotificationConsumer(
      () => this.queueManager.getChannel(),
      10 // Prefetch 10 messages
    );

    console.log('[NotificationWorker] Worker started. Waiting for messages...');

    await this.consumer.startConsuming(async (payload) => {
      console.log(`[NotificationWorker] Processing notification job: ${payload.notificationId}`);
      await this.notificationService.processNotificationJob(payload.notificationId);
      console.log(`[NotificationWorker] Notification job ${payload.notificationId} processed successfully.`);
    });
  }

  async stop(): Promise<void> {
    if (this.consumer) {
      await this.consumer.stopConsuming();
    }
    await this.queueManager.close();
    console.log('[NotificationWorker] Worker stopped.');
  }
}
