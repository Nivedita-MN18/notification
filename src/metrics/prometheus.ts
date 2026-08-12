import client from 'prom-client';

export const register = new client.Registry();

client.collectDefaultMetrics({ register });

export const notificationSentTotal = new client.Counter({
  name: 'notification_sent_total',
  help: 'Total number of notifications successfully sent',
  labelNames: ['type', 'channel'],
  registers: [register],
});

export const notificationFailedTotal = new client.Counter({
  name: 'notification_failed_total',
  help: 'Total number of notifications failed',
  labelNames: ['type', 'channel', 'reason'],
  registers: [register],
});

export const notificationDeliveredTotal = new client.Counter({
  name: 'notification_delivered_total',
  help: 'Total number of notifications confirmed delivered by webhooks',
  labelNames: ['type', 'channel'],
  registers: [register],
});

export const notificationRetryTotal = new client.Counter({
  name: 'notification_retry_total',
  help: 'Total number of notification retries executed',
  registers: [register],
});

export const queueDepthGauge = new client.Gauge({
  name: 'queue_depth',
  help: 'Current number of messages waiting in the queue',
  labelNames: ['queue_name'],
  registers: [register],
});

export const dlqSizeGauge = new client.Gauge({
  name: 'dlq_size',
  help: 'Current number of events in Dead-Letter Queue',
  registers: [register],
});

export const providerLatencyHistogram = new client.Histogram({
  name: 'provider_latency_seconds',
  help: 'Provider latency breakdown in seconds',
  labelNames: ['provider'],
  buckets: [0.05, 0.1, 0.25, 0.5, 1, 2.5, 5],
  registers: [register],
});
