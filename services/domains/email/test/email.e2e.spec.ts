import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';

import { EmailModule } from '../src/email.module';
import { EmailService } from '../src/email.service';

describe('Email service (e2e)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    process.env.SYSTEM_API_KEY = 'system-key';
    process.env.SERVICE_TOKEN_INTERNAL = 'internal-token';
    process.env.EMAIL_PROVIDER = 'brevo';
    process.env.BREVO_API_KEY = 'brevo-key';
    process.env.CORS_ORIGINS = 'http://localhost:4000';
    process.env.SERVICE_IP = 'http://localhost:3002';

    const moduleRef = await Test.createTestingModule({
      imports: [EmailModule],
    })
      .overrideProvider(EmailService)
      .useValue({
        sendVerificationCode: jest.fn().mockResolvedValue({ success: true, messageId: 'test' }),
      })
      .compile();

    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api');
    await app.init();
  });

  afterAll(async () => {
    await app?.close();
  });

  it('GET /health is public', async () => {
    await request(app.getHttpServer()).get('/api/health').expect(200);
  });

  it('POST /api/email/send-verification-code requires x-system-key', async () => {
    await request(app.getHttpServer())
      .post('/api/email/send-verification-code')
      .send({ email: 'a@b.com', code: '123456' })
      .expect(401);
  });

  it('POST /api/email/send-verification-code accepts x-system-key', async () => {
    await request(app.getHttpServer())
      .post('/api/email/send-verification-code')
      .set('x-system-key', 'system-key')
      .send({ email: 'a@b.com', code: '123456' })
      .expect(200);
  });

  it('POST /api/email/send-verification-code accepts x-system-api-key', async () => {
    await request(app.getHttpServer())
      .post('/api/email/send-verification-code')
      .set('x-system-api-key', 'system-key')
      .send({ email: 'a@b.com', code: '123456' })
      .expect(200);
  });

  it('POST /api/email/send-verification-code accepts x-service-token', async () => {
    await request(app.getHttpServer())
      .post('/api/email/send-verification-code')
      .set('x-service-token', 'internal-token')
      .send({ email: 'a@b.com', code: '123456' })
      .expect(200);
  });

  it('POST /api/email/send-verification-code rejects payload with extra fields', async () => {
    await request(app.getHttpServer())
      .post('/api/email/send-verification-code')
      .set('x-system-key', 'system-key')
      .send({ email: 'a@b.com', code: '123456', injected: 'nope' })
      .expect(400);
  });

  it('POST /api/email/send-verification-code rejects invalid email format', async () => {
    await request(app.getHttpServer())
      .post('/api/email/send-verification-code')
      .set('x-system-key', 'system-key')
      .send({ email: 'bad-email', code: '123456' })
      .expect(400);
  });
});
