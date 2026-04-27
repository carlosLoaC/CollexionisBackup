import { NotificationStatus } from '@collexionis/lib/enums';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { NotificationsService } from './notifications.service';
import { PrismaService } from './prisma.service';

jest.mock('@collexionis/lib/utils', () => ({
  fetchWithTimeout: jest.fn(),
}));

import { fetchWithTimeout } from '@collexionis/lib/utils';

const ACTOR_ID = '7b8c6649-f023-4332-96c5-2849527efde7';

describe('NotificationsService', () => {
  let service: NotificationsService;

  const mockPrismaService: any = {
    profile: {
      findFirst: jest.fn(),
      findMany: jest.fn(),
    },
    actor: {
      findMany: jest.fn(),
    },
    notification: {
      createMany: jest.fn(),
      findMany: jest.fn(),
      count: jest.fn(),
      findFirst: jest.fn(),
      update: jest.fn(),
    },
    pushToken: {
      findMany: jest.fn(),
      deleteMany: jest.fn(),
    },
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        NotificationsService,
        { provide: PrismaService, useValue: mockPrismaService },
      ],
    }).compile();

    service = module.get<NotificationsService>(NotificationsService);

    // Reset all mocks but provide default implementations
    jest.clearAllMocks();
    mockPrismaService.profile.findMany.mockResolvedValue([]);
    mockPrismaService.actor.findMany.mockResolvedValue([]);
    mockPrismaService.notification.createMany.mockResolvedValue({ count: 0 });
    mockPrismaService.pushToken.findMany.mockResolvedValue([]);
    mockPrismaService.pushToken.deleteMany.mockResolvedValue({ count: 0 });
    (fetchWithTimeout as jest.Mock).mockResolvedValue({ ok: true, status: 200, json: async () => ({ data: [] }) });
  });

  it('lists notifications with pagination', async () => {
    // Mock identity resolution with persistent mocks
    mockPrismaService.profile.findMany.mockResolvedValue([
      { id: ACTOR_ID, authUserId: '5c86e2c8-34d1-4637-bd24-9cc83865738a' },
    ]);
    mockPrismaService.actor.findMany.mockResolvedValue([
      { id: ACTOR_ID, authUserId: '5c86e2c8-34d1-4637-bd24-9cc83865738a', profileId: ACTOR_ID },
    ]);
    mockPrismaService.profile.findFirst.mockResolvedValue({ id: ACTOR_ID, authUserId: '5c86e2c8-34d1-4637-bd24-9cc83865738a' });

    // Mock notification fetch
    mockPrismaService.notification.findMany.mockResolvedValueOnce([
      {
        id: 'n1',
        suggestionId: 's1',
        recipientId: ACTOR_ID,
        type: 'SUGGESTION_CREATED',
        status: 'UNREAD',
        title: 'New suggestion',
        body: null,
        actionUrl: null,
        createdAt: new Date(),
        readAt: null,
        archivedAt: null,
      },
    ]);
    mockPrismaService.notification.count.mockResolvedValueOnce(1);

    const result = await service.listForRecipient(ACTOR_ID, { page: 1, limit: 20 });

    expect(result.data).toHaveLength(1);
    expect(result.pagination.total).toBe(1);
  });

  it('marks a notification as read', async () => {
    // Mock identity resolution
    mockPrismaService.profile.findMany.mockResolvedValue([
      { id: ACTOR_ID, authUserId: '5c86e2c8-34d1-4637-bd24-9cc83865738a' },
    ]);
    mockPrismaService.actor.findMany.mockResolvedValue([
      { id: ACTOR_ID, authUserId: '5c86e2c8-34d1-4637-bd24-9cc83865738a', profileId: ACTOR_ID },
    ]);
    mockPrismaService.profile.findFirst.mockResolvedValue({ id: ACTOR_ID, authUserId: '5c86e2c8-34d1-4637-bd24-9cc83865738a' });

    // Mock notification fetch and update
    mockPrismaService.notification.findFirst.mockResolvedValueOnce({
      id: 'n1', recipientId: ACTOR_ID, readAt: null, archivedAt: null,
    });
    mockPrismaService.notification.update.mockResolvedValueOnce({
      id: 'n1',
      suggestionId: 's1',
      recipientId: ACTOR_ID,
      type: 'SUGGESTION_CREATED',
      status: NotificationStatus.READ,
      title: 'New suggestion',
      body: null,
      actionUrl: null,
      createdAt: new Date(),
      readAt: new Date(),
      archivedAt: null,
    });

    const result = await service.updateStatus('n1', ACTOR_ID, { status: 'READ' });

    expect(result.status).toBe(NotificationStatus.READ);
  });

  it('rejects unsupported statuses', async () => {
    await expect(service.updateStatus('n1', ACTOR_ID, { status: 'UNREAD' })).rejects.toThrow(
      BadRequestException,
    );
  });

  it('throws when notification is not found', async () => {
    // Mock identity resolution
    mockPrismaService.profile.findMany.mockResolvedValue([
      { id: ACTOR_ID, authUserId: '5c86e2c8-34d1-4637-bd24-9cc83865738a' },
    ]);
    mockPrismaService.actor.findMany.mockResolvedValue([
      { id: ACTOR_ID, authUserId: '5c86e2c8-34d1-4637-bd24-9cc83865738a', profileId: ACTOR_ID },
    ]);
    mockPrismaService.profile.findFirst.mockResolvedValue({ id: ACTOR_ID, authUserId: '5c86e2c8-34d1-4637-bd24-9cc83865738a' });

    // Mock notification fetch - returns null
    mockPrismaService.notification.findFirst.mockResolvedValueOnce(null);

    await expect(service.updateStatus('n1', ACTOR_ID, { status: 'READ' })).rejects.toThrow(
      NotFoundException,
    );
  });

  it('dispatches notifications and skips push when disabled', async () => {
    const result = await service.dispatchEvent({
      recipientIds: [ACTOR_ID, ACTOR_ID],
      type: 'OFFER_RECEIVED' as any,
      title: 'Offer received',
      body: 'body',
      sendPush: false,
    });

    expect(mockPrismaService.notification.createMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: [
          expect.objectContaining({ recipientId: ACTOR_ID, title: 'Offer received' }),
        ],
      }),
    );
    expect(result).toEqual({ delivered: 1, pushed: 0 });
  });

  it('returns empty delivery when recipient list is empty', async () => {
    await expect(
      service.dispatchEvent({ recipientIds: [], type: 'OFFER_RECEIVED' as any, title: 'x' }),
    ).resolves.toEqual({ delivered: 0, pushed: 0 });
  });

  it('rejects dispatch when required fields are missing', async () => {
    await expect(
      service.dispatchEvent({ recipientIds: [ACTOR_ID], type: undefined as any, title: 'x' }),
    ).rejects.toThrow(BadRequestException);

    await expect(
      service.dispatchEvent({ recipientIds: [ACTOR_ID], type: 'OFFER_RECEIVED' as any, title: '' }),
    ).rejects.toThrow(BadRequestException);
  });

  it('counts unread notifications', async () => {
    mockPrismaService.notification.count.mockResolvedValueOnce(7);

    await expect(service.countUnreadForRecipient(ACTOR_ID)).resolves.toEqual({ unread: 7 });
    expect(mockPrismaService.notification.count).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ recipientId: ACTOR_ID, status: NotificationStatus.UNREAD }),
      }),
    );
  });

  it('lists with default pagination and status-first ordering when status is not provided', async () => {
    mockPrismaService.notification.findMany.mockResolvedValueOnce([]);
    mockPrismaService.notification.count.mockResolvedValueOnce(0);

    await service.listForRecipient(ACTOR_ID, {});

    expect(mockPrismaService.notification.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        orderBy: [{ status: 'asc' }, { createdAt: 'desc' }],
        skip: 0,
        take: 20,
      }),
    );
  });

  it('sends push and removes invalid provider tokens from response', async () => {
    mockPrismaService.pushToken.findMany.mockResolvedValueOnce([
      { token: 'ExponentPushToken[a]', actorId: ACTOR_ID },
      { token: 'ExponentPushToken[b]', actorId: ACTOR_ID },
    ]);
    (fetchWithTimeout as jest.Mock).mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({
        data: [
          { status: 'ok' },
          { status: 'error', details: { error: 'DeviceNotRegistered' } },
        ],
      }),
    });

    const result = await service.dispatchEvent({
      recipientIds: [ACTOR_ID],
      type: 'OFFER_RECEIVED' as any,
      title: 'push title',
      sendPush: true,
    });

    expect(result).toEqual({ delivered: 1, pushed: 2 });
    expect(mockPrismaService.pushToken.deleteMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { token: { in: ['ExponentPushToken[b]'] } },
      }),
    );
  });

  it('handles push provider non-ok response without throwing', async () => {
    mockPrismaService.pushToken.findMany.mockResolvedValueOnce([
      { token: 'ExponentPushToken[c]', actorId: ACTOR_ID },
    ]);
    (fetchWithTimeout as jest.Mock).mockResolvedValueOnce({ ok: false, status: 503, json: async () => ({}) });

    await expect(
      service.dispatchEvent({
        recipientIds: [ACTOR_ID],
        type: 'OFFER_RECEIVED' as any,
        title: 'push title',
        sendPush: true,
      }),
    ).resolves.toEqual({ delivered: 1, pushed: 0 });
  });
});
