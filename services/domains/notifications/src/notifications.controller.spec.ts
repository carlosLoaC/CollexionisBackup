import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { BadRequestException } from '@nestjs/common';
import { PATH_METADATA } from '@nestjs/common/constants';
import { Test, TestingModule } from '@nestjs/testing';
import { NotificationsController } from './notifications.controller';
import { NotificationsService } from './notifications.service';

const ACTOR_ID = '7b8c6649-f023-4332-96c5-2849527efde7';

describe('NotificationsController', () => {
  let controller: NotificationsController;

  const mockNotificationsService: any = {
    listForRecipient: jest.fn(),
    updateStatus: jest.fn(),
    dispatchEvent: jest.fn(),
  };

  const originalEnv = process.env;

  beforeEach(async () => {
    process.env = { ...originalEnv };
    delete process.env.SYSTEM_API_KEY;
    delete process.env.NODE_ENV;

    const module: TestingModule = await Test.createTestingModule({
      controllers: [NotificationsController],
      providers: [{ provide: NotificationsService, useValue: mockNotificationsService }],
    }).compile();

    controller = module.get<NotificationsController>(NotificationsController);
    jest.clearAllMocks();
  });

  afterAll(() => {
    process.env = originalEnv;
  });

  it('lists notifications for actor', async () => {
    mockNotificationsService.listForRecipient.mockResolvedValueOnce({ data: [], pagination: { total: 0 } });

    const result = await controller.listNotifications(ACTOR_ID, {} as any);

    expect(result.pagination.total).toBe(0);
    expect(mockNotificationsService.listForRecipient).toHaveBeenCalledWith(ACTOR_ID, {
      status: undefined,
      page: undefined,
      limit: undefined,
    });
  });

  it('uses controller path without duplicated api prefix', () => {
    const controllerPath = Reflect.getMetadata(PATH_METADATA, NotificationsController);
    expect(controllerPath).toBe('notifications');
  });

  it('rejects missing actor header', async () => {
    await expect(controller.listNotifications('', {} as any)).rejects.toThrow(BadRequestException);
  });

  it('updates notification status', async () => {
    mockNotificationsService.updateStatus.mockResolvedValueOnce({ id: 'n1', status: 'READ' });

    const result = await controller.updateNotificationStatus('n1', ACTOR_ID, { status: 'READ' });

    expect(result.status).toBe('READ');
  });

  describe('SECURITY: dispatchInternal system key', () => {
    it('SECURITY: rejects dispatch when SYSTEM_API_KEY is not configured', async () => {
      delete process.env.SYSTEM_API_KEY;

      await expect(
        controller.dispatchInternal('any-key', {
          recipientIds: ['u1'],
          type: 'OFFER_RECEIVED' as any,
          title: 'Test',
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('SECURITY: rejects dispatch when key is set but caller provides wrong key', async () => {
      process.env.SYSTEM_API_KEY = 'correct-secret';

      await expect(
        controller.dispatchInternal('wrong-secret', {
          recipientIds: ['u1'],
          type: 'OFFER_RECEIVED' as any,
          title: 'Test',
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('SECURITY: rejects dispatch in production when SYSTEM_API_KEY is not configured', async () => {
      process.env.NODE_ENV = 'production';
      delete process.env.SYSTEM_API_KEY;

      await expect(
        controller.dispatchInternal('anything', {
          recipientIds: ['u1'],
          type: 'OFFER_RECEIVED' as any,
          title: 'Test',
        }),
      ).rejects.toThrow(BadRequestException);
    });
  });
});
