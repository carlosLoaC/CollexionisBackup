import { BadRequestException, UnauthorizedException } from '@nestjs/common';
import { TransactionsController } from '../../src/transactions/transactions.controller';

const ACTOR_ID = '7f4f77d9-a284-47fd-bc8a-dddfa20840cc';

function makeBearerJwt(payload: Record<string, unknown> = {}): string {
  const header = Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url');
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  return `Bearer ${header}.${body}.signature`;
}

describe('TransactionsController', () => {
  const serviceMock: any = {
    getAllTransactions: jest.fn(),
    getAllDisputes: jest.fn(),
    getMyTransactions: jest.fn(),
    getMyTransfers: jest.fn(),
    getMyDisputes: jest.fn(),
    getTransactionById: jest.fn(),
    getTransactionGuide: jest.fn(),
    answerTransactionGuide: jest.fn(),
    listMeetingPlaces: jest.fn(),
    confirmTransfer: jest.fn(),
    confirmTransaction: jest.fn(),
    cancelTransaction: jest.fn(),
    openDispute: jest.fn(),
    resolveDispute: jest.fn(),
    resolveDisputeAsSystem: jest.fn(),
  };

  const req = {
    headers: { authorization: makeBearerJwt({ activeActorId: ACTOR_ID }), 'x-actor-id': ACTOR_ID },
  } as any;
  const originalEnv = process.env;

  beforeEach(() => {
    jest.clearAllMocks();
    process.env = { ...originalEnv, SYSTEM_API_KEY: 'sys-key-1' };
  });

  afterAll(() => {
    process.env = originalEnv;
  });

  it('validates system key for admin endpoints', async () => {
    const controller = new TransactionsController(serviceMock);
    await expect(controller.getAllTransactions('bad-key')).rejects.toThrow(UnauthorizedException);
    await expect(controller.getAllDisputes('bad-key')).rejects.toThrow(UnauthorizedException);
  });

  it('delegates admin and actor-scoped read endpoints', async () => {
    const controller = new TransactionsController(serviceMock);
    serviceMock.getAllTransactions.mockResolvedValueOnce([{ id: 't1' }]);
    serviceMock.getAllDisputes.mockResolvedValueOnce([{ id: 'd1' }]);
    serviceMock.getMyTransactions.mockResolvedValueOnce([{ id: 't2' }]);
    serviceMock.getMyTransfers.mockResolvedValueOnce([{ id: 'tr1' }]);
    serviceMock.getMyDisputes.mockResolvedValueOnce([{ id: 'd2' }]);
    serviceMock.getTransactionById.mockResolvedValueOnce({ id: 't3' });
    serviceMock.getTransactionGuide.mockResolvedValueOnce({ step: 'x' });
    serviceMock.listMeetingPlaces.mockResolvedValueOnce([{ name: 'place' }]);

    await expect(controller.getAllTransactions('sys-key-1')).resolves.toEqual({ data: [{ id: 't1' }] });
    await expect(controller.getAllDisputes('sys-key-1')).resolves.toEqual({ data: [{ id: 'd1' }] });
    await expect(controller.getMyTransactions(req)).resolves.toEqual({ data: [{ id: 't2' }] });
    await expect(controller.getMyTransfers(req)).resolves.toEqual({ data: [{ id: 'tr1' }] });
    await expect(controller.getMyDisputes(req)).resolves.toEqual({ data: [{ id: 'd2' }] });
    await expect(controller.getById('t3', req)).resolves.toEqual({ id: 't3' });
    await expect(controller.getGuide('t3', req)).resolves.toEqual({ step: 'x' });
    await expect(controller.listMeetingPlaces('Bogota', 'North')).resolves.toEqual({ data: [{ name: 'place' }] });
  });

  it('validates required fields for answer/dispute/resolve endpoints', async () => {
    const controller = new TransactionsController(serviceMock);

    await expect(controller.answerGuide('t1', req, { stepKey: undefined as any, value: 'x' } as any)).rejects.toThrow(
      BadRequestException,
    );
    await expect(controller.openDispute('t1', req, { reason: '' })).rejects.toThrow(BadRequestException);
    await expect(controller.resolveDispute('d1', req, { action: undefined as any })).rejects.toThrow(BadRequestException);
    await expect(
      controller.resolveDisputeAsSystem('d1', 'sys-key-1', '', { action: 'RESUME' }),
    ).rejects.toThrow(BadRequestException);
    await expect(
      controller.resolveDisputeAsSystem('d1', 'sys-key-1', ACTOR_ID, { action: undefined as any }),
    ).rejects.toThrow(BadRequestException);
  });

  it('delegates mutation endpoints', async () => {
    const controller = new TransactionsController(serviceMock);
    serviceMock.answerTransactionGuide.mockResolvedValueOnce({ ok: true });
    serviceMock.confirmTransfer.mockResolvedValueOnce({ ok: true });
    serviceMock.confirmTransaction.mockResolvedValueOnce({ ok: true });
    serviceMock.cancelTransaction.mockResolvedValueOnce({ ok: true });
    serviceMock.openDispute.mockResolvedValueOnce({ ok: true });
    serviceMock.resolveDispute.mockResolvedValueOnce({ ok: true });
    serviceMock.resolveDisputeAsSystem.mockResolvedValueOnce({ ok: true });

    await expect(controller.answerGuide('t1', req, { stepKey: 'DELIVERY_MODE', value: 'pickup' } as any)).resolves.toEqual(
      { ok: true },
    );
    await expect(controller.confirmTransfer('t1', 'tr1', req)).resolves.toEqual({ ok: true });
    await expect(controller.confirmTransaction('t1', req)).resolves.toEqual({ ok: true });
    await expect(controller.cancelTransaction('t1', req, { reason: 'x' })).resolves.toEqual({ ok: true });
    await expect(controller.openDispute('t1', req, { reason: 'damaged' })).resolves.toEqual({ ok: true });
    await expect(controller.resolveDispute('d1', req, { action: 'RESUME' })).resolves.toEqual({ ok: true });
    await expect(
      controller.resolveDisputeAsSystem('d1', 'sys-key-1', ACTOR_ID, { action: 'REJECT' }),
    ).resolves.toEqual({ ok: true });
  });
});
