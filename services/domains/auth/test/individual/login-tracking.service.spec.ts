import { BadRequestException } from '@nestjs/common';
import { LoginTrackingService } from '../../src/individual/login-tracking.service';
import { hashIPAddress } from '@collexionis/lib/utils';

jest.mock('@collexionis/lib/utils', () => ({
  ...jest.requireActual('@collexionis/lib/utils'),
  hashIPAddress: jest.fn((ip: string) => `hash:${ip}`),
}));

describe('LoginTrackingService', () => {
  const prisma = {
    loginAttempt: {
      create: jest.fn(),
      count: jest.fn(),
      findMany: jest.fn(),
      deleteMany: jest.fn(),
    },
  } as any;

  const audit = {
    logAction: jest.fn(),
  } as any;

  let service: LoginTrackingService;

  beforeEach(() => {
    jest.clearAllMocks();
    (hashIPAddress as jest.Mock).mockImplementation((ip: string) => `hash:${ip}`);
    service = new LoginTrackingService(prisma, audit);
  });

  it('validates required fields and returns false on empty checks', async () => {
    await expect(service.recordLoginAttempt('', null, '', false)).rejects.toThrow(BadRequestException);
    await expect(service.isUserLockedOut('')).resolves.toBe(false);
    await expect(service.isIPTemporarilyBanned('')).resolves.toBe(false);
  });

  it('records successful login without alert', async () => {
    await service.recordLoginAttempt('u@mail.com', 'auth-1', '1.1.1.1', true);
    expect(prisma.loginAttempt.create).toHaveBeenCalled();
    expect(audit.logAction).toHaveBeenCalledWith(expect.objectContaining({ action: 'login_success' }));
  });

  it('alerts suspicious failures when thresholds are reached', async () => {
    prisma.loginAttempt.count
      .mockResolvedValueOnce(10)
      .mockResolvedValueOnce(50);

    await service.recordLoginAttempt('u@mail.com', null, '2.2.2.2', false, 'wrong_password');
    expect(audit.logAction).toHaveBeenCalledWith(expect.objectContaining({ action: 'login_failed', severity: 'HIGH' }));
  });

  it('returns failed attempts and login history', async () => {
    prisma.loginAttempt.findMany
      .mockResolvedValueOnce([
        { failureReason: 'x', attemptedAt: new Date('2026-04-10T00:00:00Z'), ipHash: 'abcdef1234567890zz' },
      ])
      .mockResolvedValueOnce([
        { success: true, failureReason: null, attemptedAt: new Date('2026-04-10T00:00:00Z'), ipHash: 'abcdef1234567890zz' },
      ]);

    const failed = await service.getFailedAttempts('u@mail.com', 12);
    expect(failed[0].ipHashPrefix).toBe('abcdef1234567890');

    const history = await service.getLoginHistory('auth-1', 30);
    expect(history[0].status).toBe('SUCCESS');
  });

  it('validates and executes reset/cleanup', async () => {
    await expect(service.getFailedAttempts('')).rejects.toThrow(BadRequestException);
    await expect(service.getLoginHistory('')).rejects.toThrow(BadRequestException);
    await expect(service.resetFailedAttempts('')).rejects.toThrow(BadRequestException);

    await service.resetFailedAttempts('u@mail.com');
    expect(prisma.loginAttempt.deleteMany).toHaveBeenCalledWith(expect.objectContaining({ where: { email: 'u@mail.com', success: false } }));

    prisma.loginAttempt.deleteMany.mockResolvedValueOnce({ count: 7 });
    await expect(service.cleanupOldAttempts(15)).resolves.toBe(7);
  });
});
