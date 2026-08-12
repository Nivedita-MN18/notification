import { describe, it, expect } from 'vitest';
import { TemplateService } from '../../src/services/template.service.js';

describe('TemplateService', () => {
  const service = new TemplateService();

  it('renders standard welcome_email template correctly', () => {
    const result = service.render('welcome_email', { name: 'Alice', userId: 'usr_123' });
    expect(result.subject).toBe('Welcome, Alice!');
    expect(result.body).toBe('Hello Alice, welcome to our platform! Your account ID is usr_123.');
  });

  it('renders otp_email template correctly', () => {
    const result = service.render('otp_email', { code: '849201', expiryMinutes: 10 });
    expect(result.subject).toBe('Your Verification Code: 849201');
    expect(result.body).toBe('Your verification code is 849201. It will expire in 10 minutes.');
  });

  it('throws error when template ID is not found', () => {
    expect(() => service.render('non_existent', {})).toThrow("Template with ID 'non_existent' not found");
  });

  it('throws error when required variable is missing', () => {
    expect(() => service.render('welcome_email', { name: 'Alice' })).toThrow(
      "Missing required template variable: '{{userId}}'"
    );
  });
});
