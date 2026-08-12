"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.NotificationConsumer = void 0;
const connection_js_1 = require("./connection.js");
class NotificationConsumer {
    getChannel;
    prefetchCount;
    isConsuming = false;
    consumerTag = null;
    constructor(getChannel, prefetchCount = 10) {
        this.getChannel = getChannel;
        this.prefetchCount = prefetchCount;
    }
    async startConsuming(handler) {
        if (this.isConsuming) {
            return;
        }
        const channel = this.getChannel();
        await channel.prefetch(this.prefetchCount);
        const res = await channel.consume(connection_js_1.QUEUE_CONFIG.QUEUE_NAME, async (msg) => {
            if (!msg) {
                return;
            }
            try {
                const payload = JSON.parse(msg.content.toString());
                await handler(payload);
                channel.ack(msg);
            }
            catch (error) {
                console.error('[NotificationConsumer] Job execution failed:', error);
                // Requeue transient errors (or drop if unparseable)
                const isParseError = error instanceof SyntaxError;
                channel.nack(msg, false, !isParseError);
            }
        }, { noAck: false } // Manual acknowledgment enabled
        );
        this.consumerTag = res.consumerTag;
        this.isConsuming = true;
    }
    async stopConsuming() {
        if (!this.isConsuming || !this.consumerTag) {
            return;
        }
        const channel = this.getChannel();
        await channel.cancel(this.consumerTag);
        this.isConsuming = false;
        this.consumerTag = null;
    }
}
exports.NotificationConsumer = NotificationConsumer;
