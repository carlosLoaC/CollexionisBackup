import { BadRequestException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EmailProvider, EmailType } from '@collexionis/lib';
import { EmailService } from '../src/email.service';

type BrevoApiMock = {
  sendTransacEmail: jest.Mock;
};

describe('EmailService', () => {
  const envBackup = {
    EMAIL_PROVIDER: process.env.EMAIL_PROVIDER,
    BREVO_API_KEY: process.env.BREVO_API_KEY,
    EMAIL_RATE_LIMIT_PER_EMAIL: process.env.EMAIL_RATE_LIMIT_PER_EMAIL,
    EMAIL_RATE_LIMIT_WINDOW_MS: process.env.EMAIL_RATE_LIMIT_WINDOW_MS,
    APP_URL: process.env.APP_URL,
    EMAIL_FROM: process.env.EMAIL_FROM,
    SENDER_NAME: process.env.SENDER_NAME,
    UPSTASH_REDIS_REST_URL: process.env.UPSTASH_REDIS_REST_URL,
    UPSTASH_REDIS_REST_TOKEN: process.env.UPSTASH_REDIS_REST_TOKEN,
    BREVO_DISABLE: process.env.BREVO_DISABLE,
    IP_ADDRESS: process.env.IP_ADDRESS,
    NODE_ENV: process.env.NODE_ENV,
    SMTP_USER: process.env.SMTP_USER,
    SMTP_PASS: process.env.SMTP_PASS,
  };

  const restoreEnv = () => {
    process.env.EMAIL_PROVIDER = envBackup.EMAIL_PROVIDER;
    process.env.BREVO_API_KEY = envBackup.BREVO_API_KEY;
    process.env.EMAIL_RATE_LIMIT_PER_EMAIL = envBackup.EMAIL_RATE_LIMIT_PER_EMAIL;
    process.env.EMAIL_RATE_LIMIT_WINDOW_MS = envBackup.EMAIL_RATE_LIMIT_WINDOW_MS;
    process.env.APP_URL = envBackup.APP_URL;
    process.env.EMAIL_FROM = envBackup.EMAIL_FROM;
    process.env.SENDER_NAME = envBackup.SENDER_NAME;
    process.env.UPSTASH_REDIS_REST_URL = envBackup.UPSTASH_REDIS_REST_URL;
    process.env.UPSTASH_REDIS_REST_TOKEN = envBackup.UPSTASH_REDIS_REST_TOKEN;
    process.env.BREVO_DISABLE = envBackup.BREVO_DISABLE;
    process.env.IP_ADDRESS = envBackup.IP_ADDRESS;
    process.env.NODE_ENV = envBackup.NODE_ENV;
    process.env.SMTP_USER = envBackup.SMTP_USER;
    process.env.SMTP_PASS = envBackup.SMTP_PASS;
  };

  const createService = (): EmailService => {
    const config = new ConfigService();
    return new EmailService(config);
  };

  const setBrevoApiInstance = (service: EmailService, mock: BrevoApiMock) => {
    Object.defineProperty(service, 'brevoApiInstance', {
      value: mock,
      writable: true,
      configurable: true,
    });
  };

  beforeEach(() => {
    process.env.EMAIL_PROVIDER = 'brevo';
    process.env.BREVO_API_KEY = 'xkeysib-valid-key-123';
    process.env.EMAIL_RATE_LIMIT_PER_EMAIL = '5';
    process.env.EMAIL_RATE_LIMIT_WINDOW_MS = '3600000';
    process.env.APP_URL = 'https://app.collexionis.com';
    process.env.EMAIL_FROM = 'noreply@collexionis.com';
    process.env.SENDER_NAME = 'Collexionis';
    delete process.env.BREVO_DISABLE;
    delete process.env.IP_ADDRESS;
    process.env.NODE_ENV = 'test';
    delete process.env.SMTP_USER;
    delete process.env.SMTP_PASS;
    delete process.env.UPSTASH_REDIS_REST_URL;
    delete process.env.UPSTASH_REDIS_REST_TOKEN;
  });

  afterEach(() => {
    restoreEnv();
  });

  it('loads templates and exposes health metadata', async () => {
    const service = createService();

    expect(service.listTemplates()).toContain(EmailType.VERIFICATION);
    expect(service.getTemplate(EmailType.WELCOME_PIONEER)).toBeDefined();

    const health = await service.health();
    expect(health.status).toBe('ok');
    expect(health.provider).toBe(EmailProvider.BREVO);
    expect(health.templatesLoaded.length).toBeGreaterThan(0);
  });

  it('sends verification code through template pipeline', async () => {
    const service = createService();
    const sendMock = jest.fn().mockResolvedValue({ messageId: 'brevo-1' });
    setBrevoApiInstance(service, { sendTransacEmail: sendMock });

    const result = await service.sendVerificationCode('user@example.com', '123456');

    expect(result.success).toBe(true);
    expect(result.messageId).toBe('brevo-1');
    expect(result.provider).toBe(EmailProvider.BREVO);
    expect(sendMock).toHaveBeenCalledTimes(1);

    const payload = sendMock.mock.calls[0][0] as { subject: string; to: Array<{ email: string }>; htmlContent: string };
    expect(payload.subject).toBe('Tu código de verificación - Collexionis');
    expect(payload.to[0]?.email).toBe('user@example.com');
    expect(payload.htmlContent).toContain('123456');
  });

  it('enforces in-memory rate limiting', async () => {
    process.env.EMAIL_RATE_LIMIT_PER_EMAIL = '1';
    process.env.EMAIL_RATE_LIMIT_WINDOW_MS = '3600000';
    const service = createService();
    const sendMock = jest.fn().mockResolvedValue({ messageId: 'brevo-2' });
    setBrevoApiInstance(service, { sendTransacEmail: sendMock });

    await service.sendVerificationCode('limit@example.com', '111111');
    await expect(service.sendVerificationCode('limit@example.com', '222222')).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });

  it('throws validation error when recipient is missing', async () => {
    const service = createService();
    const sendMock = jest.fn().mockResolvedValue({ messageId: 'brevo-3' });
    setBrevoApiInstance(service, { sendTransacEmail: sendMock });

    await expect(service.sendVerificationEmail('', '123456', undefined, 'User')).rejects.toBeInstanceOf(
      BadRequestException,
    );
    expect(sendMock).not.toHaveBeenCalled();
  });

  it('surfaces provider errors as bad request exceptions', async () => {
    const service = createService();
    const sendMock = jest.fn().mockRejectedValue({ response: { body: { message: 'provider down' } } });
    setBrevoApiInstance(service, { sendTransacEmail: sendMock });

    await expect(service.sendTestEmail('user@example.com')).rejects.toBeInstanceOf(BadRequestException);
  });

  it('reloads templates safely', () => {
    const service = createService();
    const previousCount = service.listTemplates().length;

    service.reloadTemplates();

    expect(service.listTemplates().length).toBe(previousCount);
  });

  it('sends template-wrapper emails for welcome and transactional flows', async () => {
    const service = createService();
    const sendMock = jest.fn().mockResolvedValue({ messageId: 'brevo-bulk' });
    setBrevoApiInstance(service, { sendTransacEmail: sendMock });

    await service.sendWelcomeEmail('welcome@example.com', 'Ana', 'collector');
    await service.sendWelcomePioneerEmail('pioneer@example.com', 'Luis');
    await service.sendInvitationEmail('invite@example.com', 'Admin', 'Org', 'member', 'token-1');
    await service.sendPasswordResetEmail('reset@example.com', '123456', 'https://app/reset', 'Ana');
    await service.sendTransactionCompletedEmail('tx@example.com', 'tx-1', 'completed');
    await service.sendActorUpgradedEmail('upgrade@example.com', 'Ana', 'user', 'collector');
    await service.sendTeamWelcomeEmail('team@example.com', 'Ana', 'manager');
    await service.sendCongratulationsEmail('win@example.com', 'Ana', 'achievement', 'great');

    expect(sendMock).toHaveBeenCalledTimes(8);
  });

  it('sends direct Brevo emails for legacy offer and test flows', async () => {
    const service = createService();
    const sendMock = jest.fn().mockResolvedValue({ messageId: 'brevo-direct' });
    setBrevoApiInstance(service, { sendTransacEmail: sendMock });

    await service.sendPasswordRecoveryEmail('recovery@example.com', 'Ana', 'https://app/recover');
    await service.sendCedulaVerificationEmail('cedula@example.com', 'Ana', 'token', '123456');
    await service.sendOfferCreatedEmail('seller@example.com', 'Item 1', 'Buyer', 10, 'https://offer');
    await service.sendOfferAcceptedEmail('buyer@example.com', 'Item 1', 'Seller', 12, 'https://tx');
    await service.sendOfferRejectedEmail('buyer@example.com', 'Item 1', 'Seller');
    await service.sendTestEmail('test@example.com');

    expect(sendMock).toHaveBeenCalledTimes(6);
  });

  it('uses computed fallback app url when explicit app url is missing', async () => {
    delete process.env.APP_URL;
    process.env.IP_ADDRESS = '10.10.10.10';
    process.env.NODE_ENV = 'production';
    const service = createService();
    const sendMock = jest.fn().mockResolvedValue({ messageId: 'brevo-url' });
    setBrevoApiInstance(service, { sendTransacEmail: sendMock });

    await service.sendTestEmail('test@example.com');

    const payload = sendMock.mock.calls[0][0] as { htmlContent: string };
    expect(payload.htmlContent).toContain('https://10.10.10.10:5173');
  });

  it('fails fast when brevo provider is disabled by environment flag', () => {
    process.env.BREVO_DISABLE = 'true';
    expect(() => createService()).toThrow('Brevo provider is disabled via BREVO_DISABLE flag');
  });

  it('rejects smtp-like keys for brevo provider', () => {
    process.env.BREVO_API_KEY = 'xsmtpsib-invalid';
    expect(() => createService()).toThrow('BREVO_API_KEY looks like an SMTP key');
  });

  it('throws when trying to send via brevo path while provider is smtp', async () => {
    process.env.EMAIL_PROVIDER = 'smtp';
    const service = createService();

    await expect(service.sendTestEmail('smtp@example.com')).rejects.toThrow('Brevo API not initialized');
  });

  it('initializes smtp provider with auth when credentials are set', () => {
    process.env.EMAIL_PROVIDER = 'smtp';
    process.env.SMTP_USER = 'smtp-user';
    process.env.SMTP_PASS = 'smtp-pass';

    const service = createService() as unknown as {
      transporter: {
        options?: {
          auth?: {
            user?: string;
            pass?: string;
          };
        };
      };
    };

    expect(service.transporter).toBeDefined();
    expect(service.transporter.options?.auth).toEqual({
      user: 'smtp-user',
      pass: 'smtp-pass',
    });
  });

  it('fails fast for unsupported sendgrid provider in classic mode', () => {
    process.env.EMAIL_PROVIDER = 'sendgrid';
    expect(() => createService()).toThrow('SendGrid provider requires async initialization');
  });

  it('fails fast for unsupported ses provider in classic mode', () => {
    process.env.EMAIL_PROVIDER = 'ses';
    expect(() => createService()).toThrow('AWS SES provider requires async initialization');
  });

  it('fails fast for unsupported resend provider in classic mode', () => {
    process.env.EMAIL_PROVIDER = 'resend';
    expect(() => createService()).toThrow('Resend provider requires async initialization');
  });

  it('surfaces Error instance message from provider failures', async () => {
    const service = createService();
    const sendMock = jest.fn().mockRejectedValue(new Error('provider exploded'));
    setBrevoApiInstance(service, { sendTransacEmail: sendMock });

    await expect(service.sendTestEmail('user@example.com')).rejects.toThrow('provider exploded');
  });

  it('surfaces string provider errors', async () => {
    const service = createService();
    const sendMock = jest.fn().mockRejectedValue('provider-string-error');
    setBrevoApiInstance(service, { sendTransacEmail: sendMock });

    await expect(service.sendTestEmail('user@example.com')).rejects.toThrow('provider-string-error');
  });

  it('falls back to unknown error when provider payload is not serializable', async () => {
    const circular: { self?: unknown } = {};
    circular.self = circular;

    const service = createService();
    const sendMock = jest.fn().mockRejectedValue({ response: { body: circular } });
    setBrevoApiInstance(service, { sendTransacEmail: sendMock });

    await expect(service.sendTestEmail('user@example.com')).rejects.toThrow('Unknown error');
  });
});
