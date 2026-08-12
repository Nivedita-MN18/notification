import { Redis } from 'ioredis';
import { EmailProvider, SendEmailPayload, SendEmailResult } from './email.provider.js';

export enum CircuitState {
  CLOSED = 'CLOSED',
  OPEN = 'OPEN',
  HALF_OPEN = 'HALF_OPEN',
}

export class CircuitBreakerProvider implements EmailProvider {
  public readonly name = 'CircuitBreakerProvider';
  private localState: CircuitState = CircuitState.CLOSED;
  private failureThreshold = 3;
  private recoveryTimeoutMs = 10000;
  private lastStateChangeTime = Date.now();

  constructor(
    private primaryProvider: EmailProvider,
    private secondaryProvider: EmailProvider,
    private redisClient?: Redis,
    private circuitName = 'email_provider_circuit'
  ) {}

  async getState(): Promise<CircuitState> {
    if (this.redisClient) {
      try {
        const state = await this.redisClient.get(`circuit:${this.circuitName}:state`);
        if (state && (state as CircuitState)) {
          return state as CircuitState;
        }
      } catch (err) {
        // Fall back to local state
      }
    }

    if (
      this.localState === CircuitState.OPEN &&
      Date.now() - this.lastStateChangeTime > this.recoveryTimeoutMs
    ) {
      this.setState(CircuitState.HALF_OPEN);
    }
    return this.localState;
  }

  private async setState(state: CircuitState): Promise<void> {
    this.localState = state;
    this.lastStateChangeTime = Date.now();

    if (this.redisClient) {
      try {
        await this.redisClient.set(`circuit:${this.circuitName}:state`, state);
      } catch (err) {}
    }
  }

  async sendEmail(dto: SendEmailPayload): Promise<SendEmailResult> {
    const currentState = await this.getState();

    if (currentState === CircuitState.OPEN) {
      console.warn('[CircuitBreaker] Circuit OPEN. Route to Secondary Provider.');
      return this.secondaryProvider.sendEmail(dto);
    }

    try {
      const result = await this.primaryProvider.sendEmail(dto);
      if (result.success) {
        if (currentState === CircuitState.HALF_OPEN) {
          await this.setState(CircuitState.CLOSED);
        }
        return result;
      }

      await this.recordFailure();
      console.warn('[CircuitBreaker] Primary Provider failed. Falling back to Secondary Provider.');
      return this.secondaryProvider.sendEmail(dto);
    } catch (err: any) {
      await this.recordFailure();
      console.warn('[CircuitBreaker] Primary Provider error. Falling back to Secondary Provider:', err);
      return this.secondaryProvider.sendEmail(dto);
    }
  }

  private async recordFailure(): Promise<void> {
    let failureCount = 0;
    if (this.redisClient) {
      try {
        failureCount = await this.redisClient.incr(`circuit:${this.circuitName}:failures`);
        await this.redisClient.expire(`circuit:${this.circuitName}:failures`, 60);
      } catch (err) {}
    } else {
      failureCount++;
    }

    if (failureCount >= this.failureThreshold) {
      await this.setState(CircuitState.OPEN);
    }
  }
}
