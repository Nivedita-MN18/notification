"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.IdempotencyService = void 0;
const crypto_1 = __importDefault(require("crypto"));
const drizzle_orm_1 = require("drizzle-orm");
const index_js_1 = require("../db/index.js");
const schema_js_1 = require("../db/schema.js");
class IdempotencyService {
    redisClient;
    database;
    constructor(redisClient, database = index_js_1.db) {
        this.redisClient = redisClient;
        this.database = database;
    }
    generateKey(eventId, type, channel) {
        const raw = `${eventId}:${type}:${channel}`;
        return crypto_1.default.createHash('sha256').update(raw).digest('hex');
    }
    async checkAndLock(key, ttlSeconds = 86400) {
        // 1. Redis Fast-Path Check
        if (this.redisClient) {
            try {
                const cachedId = await this.redisClient.get(`idempotency:${key}`);
                if (cachedId) {
                    return { isDuplicate: true, existingNotificationId: cachedId };
                }
            }
            catch (err) {
                console.warn('[IdempotencyService] Redis read failed, falling back to Postgres:', err);
            }
        }
        // 2. Postgres Source of Truth Check
        const [existing] = await this.database
            .select()
            .from(schema_js_1.notifications)
            .where((0, drizzle_orm_1.eq)(schema_js_1.notifications.idempotencyKey, key));
        if (existing) {
            // Re-populate Redis cache asynchronously
            if (this.redisClient) {
                this.redisClient.set(`idempotency:${key}`, existing.id, 'EX', ttlSeconds).catch(() => { });
            }
            return { isDuplicate: true, existingNotificationId: existing.id };
        }
        return { isDuplicate: false };
    }
    async recordSuccess(key, notificationId, ttlSeconds = 86400) {
        if (this.redisClient) {
            try {
                await this.redisClient.set(`idempotency:${key}`, notificationId, 'EX', ttlSeconds);
            }
            catch (err) {
                console.warn('[IdempotencyService] Redis write failed:', err);
            }
        }
    }
}
exports.IdempotencyService = IdempotencyService;
