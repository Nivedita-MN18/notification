export interface SendEmailPayload {
  to: string;
  subject: string;
  body: string;
}

export interface SendEmailResult {
  success: boolean;
  messageId?: string;
  error?: string;
}

export interface EmailProvider {
  name: string;
  sendEmail(payload: SendEmailPayload): Promise<SendEmailResult>;
}

export class MockEmailProvider implements EmailProvider {
  public readonly name = 'MockEmailProvider';
  private shouldFailNext = false;
  private sentEmails: SendEmailPayload[] = [];

  public setShouldFail(fail: boolean): void {
    this.shouldFailNext = fail;
  }

  public getSentEmails(): SendEmailPayload[] {
    return this.sentEmails;
  }

  public clearSentEmails(): void {
    this.sentEmails = [];
  }

  async sendEmail(payload: SendEmailPayload): Promise<SendEmailResult> {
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
