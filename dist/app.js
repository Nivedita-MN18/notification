"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.buildApp = buildApp;
const fastify_1 = __importDefault(require("fastify"));
const swagger_1 = __importDefault(require("@fastify/swagger"));
const swagger_ui_1 = __importDefault(require("@fastify/swagger-ui"));
const fastify_type_provider_zod_1 = require("fastify-type-provider-zod");
const notification_routes_js_1 = require("./routes/notification.routes.js");
const template_service_js_1 = require("./services/template.service.js");
const email_provider_js_1 = require("./services/email.provider.js");
const notification_service_js_1 = require("./services/notification.service.js");
const idempotency_service_js_1 = require("./services/idempotency.service.js");
const circuit_breaker_js_1 = require("./services/circuit-breaker.js");
const preference_service_js_1 = require("./services/preference.service.js");
const scheduler_service_js_1 = require("./services/scheduler.service.js");
function buildApp(options = {}) {
    const app = (0, fastify_1.default)({
        logger: {
            level: process.env.LOG_LEVEL || 'info',
            transport: process.env.NODE_ENV === 'development'
                ? {
                    target: 'pino-pretty',
                    options: {
                        translateTime: 'HH:MM:ss Z',
                        ignore: 'pid,hostname',
                    },
                }
                : undefined,
        },
    });
    app.setValidatorCompiler(fastify_type_provider_zod_1.validatorCompiler);
    app.setSerializerCompiler(fastify_type_provider_zod_1.serializerCompiler);
    app.register(swagger_1.default, {
        openapi: {
            info: {
                title: 'Distributed Notification System API',
                description: 'Production-Grade Distributed Notification System (Phases 1 - 11)',
                version: '11.0.0',
            },
            servers: [{ url: 'http://localhost:3000', description: 'Local Server' }],
        },
    });
    app.register(swagger_ui_1.default, {
        routePrefix: '/documentation',
        uiConfig: { docExpansion: 'list' },
    });
    const templateService = new template_service_js_1.TemplateService();
    const primaryEmailProvider = new email_provider_js_1.MockEmailProvider();
    const secondaryEmailProvider = new email_provider_js_1.MockEmailProvider();
    const redisClient = options.redisManager ? options.redisManager.getClient() : undefined;
    const circuitProvider = new circuit_breaker_js_1.CircuitBreakerProvider(primaryEmailProvider, secondaryEmailProvider, redisClient);
    const idempotencyService = new idempotency_service_js_1.IdempotencyService(redisClient);
    const preferenceService = options.preferenceService || new preference_service_js_1.PreferenceService();
    const producer = options.producer;
    const notificationService = options.notificationService ||
        new notification_service_js_1.NotificationService(templateService, circuitProvider, undefined, producer, idempotencyService, preferenceService);
    const schedulerService = options.schedulerService || new scheduler_service_js_1.SchedulerService(notificationService);
    app.register(notification_routes_js_1.notificationRoutes, {
        notificationService,
        preferenceService,
        schedulerService,
    });
    return {
        app,
        notificationService,
        preferenceService,
        schedulerService,
        circuitProvider,
        idempotencyService,
        templateService,
        producer,
    };
}
