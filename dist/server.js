"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const app_js_1 = require("./app.js");
const env_js_1 = require("./config/env.js");
const index_js_1 = require("./db/index.js");
const connection_js_1 = require("./queue/connection.js");
const producer_js_1 = require("./queue/producer.js");
const notification_worker_js_1 = require("./workers/notification.worker.js");
const queueManager = new connection_js_1.RabbitMQManager(env_js_1.env.RABBITMQ_URL);
const producer = new producer_js_1.NotificationProducer(() => queueManager.getChannel());
const worker = new notification_worker_js_1.NotificationWorker(queueManager);
const { app } = (0, app_js_1.buildApp)({ queueManager, producer });
async function start() {
    try {
        // 1. Connect RabbitMQ & setup topology
        await queueManager.connect();
        app.log.info('RabbitMQ connection & queue topology initialized.');
        // 2. Start worker consumer
        await worker.start();
        // 3. Listen HTTP server
        await app.listen({ port: env_js_1.env.PORT, host: env_js_1.env.HOST });
        app.log.info(`Server running on http://${env_js_1.env.HOST}:${env_js_1.env.PORT}`);
        app.log.info(`Documentation available on http://${env_js_1.env.HOST}:${env_js_1.env.PORT}/documentation`);
    }
    catch (err) {
        app.log.error(err, 'Failed to start server');
        process.exit(1);
    }
}
// Graceful shutdown handling
const shutdown = async (signal) => {
    app.log.info(`Received signal ${signal}. Starting graceful shutdown...`);
    try {
        await worker.stop();
        await app.close();
        await index_js_1.pool.end();
        app.log.info('Graceful shutdown completed.');
        process.exit(0);
    }
    catch (err) {
        app.log.error(err, 'Error during shutdown');
        process.exit(1);
    }
};
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
start();
