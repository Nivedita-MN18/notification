"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.TemplateService = void 0;
class TemplateService {
    templates = new Map();
    constructor() {
        // Register standard default templates
        this.templates.set('welcome_email', {
            subject: 'Welcome, {{name}}!',
            body: 'Hello {{name}}, welcome to our platform! Your account ID is {{userId}}.',
        });
        this.templates.set('otp_email', {
            subject: 'Your Verification Code: {{code}}',
            body: 'Your verification code is {{code}}. It will expire in {{expiryMinutes}} minutes.',
        });
        this.templates.set('order_confirmation', {
            subject: 'Order #{{orderId}} Confirmed',
            body: 'Thank you for your order, {{name}}! Total amount: ${{amount}}.',
        });
    }
    registerTemplate(id, subject, body) {
        this.templates.set(id, { subject, body });
    }
    render(templateId, data) {
        const template = this.templates.get(templateId);
        if (!template) {
            throw new Error(`Template with ID '${templateId}' not found`);
        }
        const renderString = (templateStr, vars) => {
            return templateStr.replace(/\{\{(\w+)\}\}/g, (_, key) => {
                if (vars[key] === undefined || vars[key] === null) {
                    throw new Error(`Missing required template variable: '{{${key}}}'`);
                }
                return String(vars[key]);
            });
        };
        return {
            subject: renderString(template.subject, data),
            body: renderString(template.body, data),
        };
    }
}
exports.TemplateService = TemplateService;
