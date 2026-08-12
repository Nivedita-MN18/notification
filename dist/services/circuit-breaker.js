"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.CircuitBreakerProvider = exports.CircuitState = void 0;
var CircuitState;
(function (CircuitState) {
    CircuitState["CLOSED"] = "CLOSED";
    CircuitState["OPEN"] = "OPEN";
    CircuitState["HALF_OPEN"] = "HALF_OPEN";
})(CircuitState || (exports.CircuitState = CircuitState = {}));
class CircuitBreakerProvider {
    primaryProvider;
    secondaryProvider;
    redisClient;
    circuitName;
    name = 'CircuitBreakerProvider';
    localState = CircuitState.CLOSED;
    failureThreshold = 3;
    recoveryTimeoutMs = 10000;
    lastStateChangeTime = Date.now();
    constructor(primaryProvider, secondaryProvider, redisClient, circuitName = 'email_provider_circuit') {
        this.primaryProvider = primaryProvider;
        this.secondaryProvider = secondaryProvider;
        this.redisClient = redisClient;
        this.circuitName = circuitName;
    }
    async getState() {
        if (this.redisClient) {
            try {
                const state = await this.redisClient.get(`circuit:${this.circuitName}:state`);
                if (state && state) {
                    return state;
                }
            }
            catch (err) {
                // Fall back to local state
            }
        }
        if (this.localState === CircuitState.OPEN &&
            Date.now() - this.lastStateChangeTime > this.recoveryTimeoutMs) {
            this.setState(CircuitState.HALF_OPEN);
        }
        return this.localState;
    }
    async setState(state) {
        this.localState = state;
        this.lastStateChangeTime = Date.now();
        if (this.redisClient) {
            try {
                await this.redisClient.set(`circuit:${this.circuitName}:state`, state);
            }
            catch (err) { }
        }
    }
    async sendEmail(dto) {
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
        }
        catch (err) {
            await this.recordFailure();
            console.warn('[CircuitBreaker] Primary Provider error. Falling back to Secondary Provider:', err);
            return this.secondaryProvider.sendEmail(dto);
        }
    }
    async recordFailure() {
        let failureCount = 0;
        if (this.redisClient) {
            try {
                failureCount = await this.redisClient.incr(`circuit:${this.circuitName}:failures`);
                await this.redisClient.expire(`circuit:${this.circuitName}:failures`, 60);
            }
            catch (err) { }
        }
        else {
            failureCount++;
        }
        if (failureCount >= this.failureThreshold) {
            await this.setState(CircuitState.OPEN);
        }
    }
}
exports.CircuitBreakerProvider = CircuitBreakerProvider;
