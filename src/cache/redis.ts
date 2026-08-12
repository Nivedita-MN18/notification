import { Redis } from 'ioredis';
import { env } from '../config/env.js';

export class RedisManager {
  private client: Redis | null = null;

  constructor(private readonly url: string = env.REDIS_URL) {}

  getClient(): Redis {
    if (!this.client) {
      this.client = new Redis(this.url, {
        lazyConnect: true,
        maxRetriesPerRequest: 3,
      });
    }
    return this.client;
  }

  async connect(): Promise<void> {
    const client = this.getClient();
    if (client.status === 'wait') {
      await client.connect();
    }
  }

  async close(): Promise<void> {
    if (this.client) {
      await this.client.quit();
      this.client = null;
    }
  }
}
