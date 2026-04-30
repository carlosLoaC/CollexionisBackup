import { BadRequestException, NotFoundException } from '@nestjs/common';
import { DeletionService } from '../../src/individual/deletion.service';

jest.mock('@collexionis/lib/utils', () => ({
  ...jest.requireActual('@collexionis/lib/utils'),
  emitAuthEvent: jest.fn().mockResolvedValue(undefined),
}));

describe('DeletionService', () => {
  const prisma = {
    accountDeletionRequest: {
      findUnique: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
    },
    actor: {
      findUnique: jest.fn(),
      update: jest.fn(),
    },
  } as any;

  const audit = { logAction: jest.fn() } as any;
  let service: DeletionService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new DeletionService(prisma, audit);
  });

  it('validates initiation and blocks duplicate pending deletion', async () => {
    await expect(service.initiateAccountDeletion('')).rejects.toThrow(BadRequestException);

    prisma.accountDeletionRequest.findUnique.mockResolvedValueOnce({ status: 'PENDING' });
    await expect(service.initiateAccountDeletion('auth-1')).rejects.toThrow(BadRequestException);
  });

  it('creates pending deletion and returns cancel token', async () => {
    prisma.accountDeletionRequest.findUnique.mockResolvedValueOnce(null);
    prisma.accountDeletionRequest.create.mockResolvedValueOnce({ id: 'dr-1', requestedAt: new Date('2026-04-10T00:00:00Z') });

    const result = await service.initiateAccountDeletion('auth-1', 'bye', '127.0.0.1', 'UA');
    expect(result.status).toBe('PENDING');
    expect(typeof result.cancellationToken).toBe('string');
    expect(audit.logAction).toHaveBeenCalledWith(expect.objectContaining({ action: 'account_deletion_initiated' }));
  });

  it('validates cancellation constraints', async () => {
    await expect(service.cancelAccountDeletion('', '')).rejects.toThrow(BadRequestException);

    prisma.accountDeletionRequest.findUnique.mockResolvedValueOnce(null);
    await expect(service.cancelAccountDeletion('auth-1', 'tok')).rejects.toThrow(NotFoundException);

    prisma.accountDeletionRequest.findUnique.mockResolvedValueOnce({ status: 'COMPLETED' });
    await expect(service.cancelAccountDeletion('auth-1', 'tok')).rejects.toThrow(BadRequestException);

    prisma.accountDeletionRequest.findUnique.mockResolvedValueOnce({
      id: 'dr-1', status: 'PENDING', verificationCodeForCancel: 'expected', cancelUntil: new Date(Date.now() + 10000),
    });
    await expect(service.cancelAccountDeletion('auth-1', 'bad')).rejects.toThrow(BadRequestException);
  });

  it('SECURITY: same-length wrong cancellation token is rejected (constant-time branch)', async () => {
    // A 64-char token (length matches a real cancellationToken from randomBytes(32).toString('hex'))
    const realToken   = 'a'.repeat(64);
    const wrongToken  = 'b'.repeat(64); // same length, different content
    prisma.accountDeletionRequest.findUnique.mockResolvedValueOnce({
      id: 'dr-sec', status: 'PENDING', verificationCodeForCancel: realToken, cancelUntil: new Date(Date.now() + 10000),
    });
    await expect(service.cancelAccountDeletion('auth-1', wrongToken)).rejects.toThrow(BadRequestException);
  });

  it('cancels deletion with valid token and returns status', async () => {
    prisma.accountDeletionRequest.findUnique.mockResolvedValueOnce({
      id: 'dr-1', status: 'PENDING', verificationCodeForCancel: 'ok', cancelUntil: new Date(Date.now() + 10000),
    });

    await service.cancelAccountDeletion('auth-1', 'ok', '127.0.0.1');
    expect(prisma.accountDeletionRequest.update).toHaveBeenCalledWith(expect.objectContaining({ where: { authUserId: 'auth-1' } }));

    prisma.accountDeletionRequest.findUnique.mockResolvedValueOnce(null);
    await expect(service.getDeletionStatus('auth-1')).resolves.toBeNull();
  });

  it('validates and executes scheduled deletion success and failure flows', async () => {
    await expect(service.executeScheduledDeletion('')).rejects.toThrow(BadRequestException);

    prisma.accountDeletionRequest.findUnique.mockResolvedValueOnce(null);
    await expect(service.executeScheduledDeletion('auth-1')).rejects.toThrow(NotFoundException);

    prisma.accountDeletionRequest.findUnique.mockResolvedValueOnce({ status: 'COMPLETED' });
    await expect(service.executeScheduledDeletion('auth-1')).rejects.toThrow(BadRequestException);

    prisma.accountDeletionRequest.findUnique.mockResolvedValueOnce({ status: 'PENDING', gracePeriodEnd: new Date(Date.now() + 10000) });
    await expect(service.executeScheduledDeletion('auth-1')).rejects.toThrow(BadRequestException);

    prisma.accountDeletionRequest.findUnique.mockResolvedValueOnce({ id: 'dr-2', status: 'PENDING', gracePeriodEnd: new Date(Date.now() - 10000) });
    prisma.actor.findUnique.mockResolvedValueOnce({ id: 'a1' });
    await service.executeScheduledDeletion('auth-1');
    expect(prisma.actor.update).toHaveBeenCalled();

    prisma.accountDeletionRequest.findUnique.mockResolvedValueOnce({ id: 'dr-3', status: 'PENDING', gracePeriodEnd: new Date(Date.now() - 10000) });
    prisma.actor.findUnique.mockRejectedValueOnce(new Error('db fail'));
    await expect(service.executeScheduledDeletion('auth-1')).rejects.toThrow('db fail');
    expect(prisma.accountDeletionRequest.update).toHaveBeenCalledWith(expect.objectContaining({ data: { status: 'FAILED' } }));
  });

  it('rejects getDeletionStatus with empty authUserId', async () => {
    await expect(service.getDeletionStatus('')).rejects.toThrow(BadRequestException);
    await expect(service.getDeletionStatus(null as any)).rejects.toThrow(BadRequestException);
  });

  it('returns status object when deletion request exists', async () => {
    prisma.accountDeletionRequest.findUnique.mockResolvedValueOnce({
      status: 'PENDING',
      requestedAt: new Date('2026-04-10T00:00:00Z'),
      gracePeriodEnd: new Date('2026-05-10T00:00:00Z'),
    });
    const result = await service.getDeletionStatus('auth-1');
    expect(result).toBeDefined();
    expect(result.status).toBe('PENDING');
    expect(result.gracePeriodEnd).toBeDefined();
  });

  it('throws when cancellation period has expired', async () => {
    const now = new Date();
    const expiredDate = new Date(now.getTime() - 10000); // 10 seconds in the past
    prisma.accountDeletionRequest.findUnique.mockResolvedValueOnce({
      id: 'dr-1',
      status: 'PENDING',
      verificationCodeForCancel: 'validtoken',
      cancelUntil: expiredDate,
    });
    await expect(service.cancelAccountDeletion('auth-1', 'validtoken')).rejects.toThrow(BadRequestException);
    expect(prisma.accountDeletionRequest.update).not.toHaveBeenCalled();
  });
});
