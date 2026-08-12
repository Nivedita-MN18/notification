"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.providerLatencyHistogram = exports.dlqSizeGauge = exports.queueDepthGauge = exports.notificationRetryTotal = exports.notificationDeliveredTotal = exports.notificationFailedTotal = exports.notificationSentTotal = exports.register = void 0;
const prom_client_1 = __importDefault(require("prom-client"));
exports.register = new prom_client_1.default.Registry();
prom_client_1.default.collectDefaultMetrics({ register: exports.register });
exports.notificationSentTotal = new prom_client_1.default.Counter({
    name: 'notification_sent_total',
    help: 'Total number of notifications successfully sent',
    labelNames: ['type', 'channel'],
    registers: [exports.register],
});
exports.notificationFailedTotal = new prom_client_1.default.Counter({
    name: 'notification_failed_total',
    help: 'Total number of notifications failed',
    labelNames: ['type', 'channel', 'reason'],
    registers: [exports.register],
});
exports.notificationDeliveredTotal = new prom_client_1.default.Counter({
    name: 'notification_delivered_total',
    help: 'Total number of notifications confirmed delivered by webhooks',
    labelNames: ['type', 'channel'],
    registers: [exports.register],
});
exports.notificationRetryTotal = new prom_client_1.default.Counter({
    name: 'notification_retry_total',
    help: 'Total number of notification retries executed',
    registers: [exports.register],
});
exports.queueDepthGauge = new prom_client_1.default.Gauge({
    name: 'queue_depth',
    help: 'Current number of messages waiting in the queue',
    labelNames: ['queue_name'],
    registers: [exports.register],
});
exports.dlqSizeGauge = new prom_client_1.default.Gauge({
    name: 'dlq_size',
    help: 'Current number of events in Dead-Letter Queue',
    registers: [exports.register],
});
exports.providerLatencyHistogram = new prom_client_1.default.Histogram({
    name: 'provider_latency_seconds',
    help: 'Provider latency breakdown in seconds',
    labelNames: ['provider'],
    buckets: [0.05, 0.1, 0.25, 0.5, 1, 2.5, 5],
    registers: [exports.register],
});
