"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.RabbitMQManager = exports.QUEUE_CONFIG = void 0;
const amqplib_1 = __importDefault(require("amqplib"));
exports.QUEUE_CONFIG = {
    EXCHANGE_NAME: 'notification_events',
    EXCHANGE_TYPE: 'direct',
    QUEUE_NAME: 'notifications_queue',
    ROUTING_KEY: 'notification.send',
};
class RabbitMQManager {
    url;
    connection = null;
    channel = null;
    constructor(url) {
        this.url = url;
    }
    async connect() {
        if (this.connection && this.channel) {
            return;
        }
        this.connection = await amqplib_1.default.connect(this.url);
        this.channel = await this.connection.createChannel();
        // Assert durable exchange
        await this.channel.assertExchange(exports.QUEUE_CONFIG.EXCHANGE_NAME, exports.QUEUE_CONFIG.EXCHANGE_TYPE, { durable: true });
        // Assert durable queue
        await this.channel.assertQueue(exports.QUEUE_CONFIG.QUEUE_NAME, {
            durable: true,
        });
        // Bind queue to exchange
        await this.channel.bindQueue(exports.QUEUE_CONFIG.QUEUE_NAME, exports.QUEUE_CONFIG.EXCHANGE_NAME, exports.QUEUE_CONFIG.ROUTING_KEY);
    }
    getChannel() {
        if (!this.channel) {
            throw new Error('RabbitMQ channel is not initialized. Call connect() first.');
        }
        return this.channel;
    }
    async close() {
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
exports.RabbitMQManager = RabbitMQManager;
