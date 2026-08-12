"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.NotificationWorker = void 0;
const connection_js_1 = require("../queue/connection.js");
const consumer_js_1 = require("../queue/consumer.js");
const notification_service_js_1 = require("../services/notification.service.js");
const template_service_js_1 = require("../services/template.service.js");
const email_provider_js_1 = require("../services/email.provider.js");
const env_js_1 = require("../config/env.js");
class NotificationWorker {
    queueManager;
    consumer = null;
    notificationService;
    constructor(queueManager, notificationService) {
        this.queueManager = queueManager || new connection_js_1.RabbitMQManager(env_js_1.env.RABBITMQ_URL);
        this.notificationService =
            notificationService ||
                new notification_service_js_1.NotificationService(new template_service_js_1.TemplateService(), new email_provider_js_1.MockEmailProvider());
    }
    async start() {
        await this.queueManager.connect();
        this.consumer = new consumer_js_1.NotificationConsumer(() => this.queueManager.getChannel(), 10 // Prefetch 10 messages
        );
        console.log('[NotificationWorker] Worker started. Waiting for messages...');
        await this.consumer.startConsuming(async (payload) => {
            console.log(`[NotificationWorker] Processing notification job: ${payload.notificationId}`);
            await this.notificationService.processNotificationJob(payload.notificationId);
            console.log(`[NotificationWorker] Notification job ${payload.notificationId} processed successfully.`);
        });
    }
    async stop() {
        if (this.consumer) {
            await this.consumer.stopConsuming();
        }
        await this.queueManager.close();
        console.log('[NotificationWorker] Worker stopped.');
    }
}
exports.NotificationWorker = NotificationWorker;
