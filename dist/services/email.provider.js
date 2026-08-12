"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.MockEmailProvider = void 0;
class MockEmailProvider {
    name = 'MockEmailProvider';
    shouldFailNext = false;
    sentEmails = [];
    setShouldFail(fail) {
        this.shouldFailNext = fail;
    }
    getSentEmails() {
        return this.sentEmails;
    }
    clearSentEmails() {
        this.sentEmails = [];
    }
    async sendEmail(payload) {
        if (this.shouldFailNext) {
            return {
                success: false,
                error: 'Mock provider simulated failure: Provider HTTP 500',
            };
        }
        this.sentEmails.push(payload);
        return {
            success: true,
            messageId: `msg_${Math.random().toString(36).substring(2, 11)}`,
        };
    }
}
exports.MockEmailProvider = MockEmailProvider;
