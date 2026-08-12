"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.RedisManager = void 0;
const ioredis_1 = require("ioredis");
const env_js_1 = require("../config/env.js");
class RedisManager {
    url;
    client = null;
    constructor(url = env_js_1.env.REDIS_URL) {
        this.url = url;
    }
    getClient() {
        if (!this.client) {
            this.client = new ioredis_1.Redis(this.url, {
                lazyConnect: true,
                maxRetriesPerRequest: 3,
            });
        }
        return this.client;
    }
    async connect() {
        const client = this.getClient();
        if (client.status === 'wait') {
            await client.connect();
        }
    }
    async close() {
        if (this.client) {
            await this.client.quit();
            this.client = null;
        }
    }
}
exports.RedisManager = RedisManager;
