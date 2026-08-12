"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.NotificationProducer = void 0;
const connection_js_1 = require("./connection.js");
class NotificationProducer {
    getChannel;
    constructor(getChannel) {
        this.getChannel = getChannel;
    }
    async publishNotificationJob(payload) {
        const channel = this.getChannel();
        const content = Buffer.from(JSON.stringify(payload));
        // Publish persistent message to durable exchange
        const published = channel.publish(connection_js_1.QUEUE_CONFIG.EXCHANGE_NAME, connection_js_1.QUEUE_CONFIG.ROUTING_KEY, content, {
            persistent: true, // deliveryMode: 2
            contentType: 'application/json',
            timestamp: Date.now(),
        });
        if (!published) {
            throw new Error(`Failed to publish message for notification ${payload.notificationId}`);
        }
        return published;
    }
}
exports.NotificationProducer = NotificationProducer;
