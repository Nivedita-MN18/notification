import { buildApp } from './app.js';
import { env } from './config/env.js';
import { pool } from './db/index.js';
import { RabbitMQManager } from './queue/connection.js';
import { NotificationProducer } from './queue/producer.js';
import { NotificationWorker } from './workers/notification.worker.js';

const queueManager = new RabbitMQManager(env.RABBITMQ_URL);
const producer = new NotificationProducer(() => queueManager.getChannel());
const worker = new NotificationWorker(queueManager);

const { app } = buildApp({ queueManager, producer });

async function start() {
  try {
    // 1. Connect RabbitMQ & setup topology
    await queueManager.connect();
    app.log.info('RabbitMQ connection & queue topology initialized.');

    // 2. Start worker consumer
    await worker.start();

    // 3. Listen HTTP server
    await app.listen({ port: env.PORT, host: env.HOST });
    app.log.info(`Server running on http://${env.HOST}:${env.PORT}`);
    app.log.info(`Documentation available on http://${env.HOST}:${env.PORT}/documentation`);
  } catch (err) {
    app.log.error(err, 'Failed to start server');
    process.exit(1);
  }
}

// Graceful shutdown handling
const shutdown = async (signal: string) => {
  app.log.info(`Received signal ${signal}. Starting graceful shutdown...`);
  try {
    await worker.stop();
    await app.close();
    await pool.end();
    app.log.info('Graceful shutdown completed.');
    process.exit(0);
  } catch (err) {
    app.log.error(err, 'Error during shutdown');
    process.exit(1);
  }
};

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));

start();
