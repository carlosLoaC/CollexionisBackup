import { UnauthorizedException } from '@nestjs/common';
import { Rol } from '@collexionis/lib/prisma-client';
import { PrismaService } from '../src/prisma.service';
import { WikiSuggestionsAdminService } from '../src/wiki_suggestions/wiki_suggestions_admin.service';

async function waitForBackgroundDispatch(ms = 25): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, ms));
}

describe('WikiSuggestionsAdminService moderation authorization', () => {
  const originalDeniedThreshold = process.env.WIKI_ADMIN_DENIED_THRESHOLD;
  const originalDeniedWindow = process.env.WIKI_ADMIN_DENIED_WINDOW_MS;
  const originalAlertRecipients = process.env.WIKI_ADMIN_ALERT_RECIPIENT_IDS;
  const originalAlertMaxRetries = process.env.WIKI_ADMIN_ALERT_MAX_RETRIES;
  const originalAlertRetryBaseMs = process.env.WIKI_ADMIN_ALERT_RETRY_BASE_MS;
  const originalAlertCooldownMs = process.env.WIKI_ADMIN_ALERT_COOLDOWN_MS;
  const originalSystemApiKey = process.env.SYSTEM_API_KEY;
  const originalFetch = global.fetch;

  beforeEach(() => {
    process.env.WIKI_ADMIN_DENIED_THRESHOLD = '3';
    process.env.WIKI_ADMIN_DENIED_WINDOW_MS = '60000';
    process.env.WIKI_ADMIN_ALERT_COOLDOWN_MS = '5000';
    delete process.env.WIKI_ADMIN_ALERT_RECIPIENT_IDS;
    process.env.SYSTEM_API_KEY = 'wiki-system-key';
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      text: async () => '',
    } as Response);
  });

  afterEach(async () => {
    // Drain fire-and-forget tasks from previous assertions to avoid cross-test bleed.
    await waitForBackgroundDispatch(300);

    if (originalDeniedThreshold === undefined) {
      delete process.env.WIKI_ADMIN_DENIED_THRESHOLD;
    } else {
      process.env.WIKI_ADMIN_DENIED_THRESHOLD = originalDeniedThreshold;
    }

    if (originalDeniedWindow === undefined) {
      delete process.env.WIKI_ADMIN_DENIED_WINDOW_MS;
    } else {
      process.env.WIKI_ADMIN_DENIED_WINDOW_MS = originalDeniedWindow;
    }

    if (originalAlertRecipients === undefined) {
      delete process.env.WIKI_ADMIN_ALERT_RECIPIENT_IDS;
    } else {
      process.env.WIKI_ADMIN_ALERT_RECIPIENT_IDS = originalAlertRecipients;
    }

    if (originalAlertMaxRetries === undefined) {
      delete process.env.WIKI_ADMIN_ALERT_MAX_RETRIES;
    } else {
      process.env.WIKI_ADMIN_ALERT_MAX_RETRIES = originalAlertMaxRetries;
    }

    if (originalAlertRetryBaseMs === undefined) {
      delete process.env.WIKI_ADMIN_ALERT_RETRY_BASE_MS;
    } else {
      process.env.WIKI_ADMIN_ALERT_RETRY_BASE_MS = originalAlertRetryBaseMs;
    }

    if (originalAlertCooldownMs === undefined) {
      delete process.env.WIKI_ADMIN_ALERT_COOLDOWN_MS;
    } else {
      process.env.WIKI_ADMIN_ALERT_COOLDOWN_MS = originalAlertCooldownMs;
    }

    if (originalSystemApiKey === undefined) {
      delete process.env.SYSTEM_API_KEY;
    } else {
      process.env.SYSTEM_API_KEY = originalSystemApiKey;
    }

    global.fetch = originalFetch;
  });

  it('rejects moderation by actor without privileged role or membership', async () => {
    const auditCreate = jest.fn().mockResolvedValue({});
    const prisma = {
      actor: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'actor-1',
          role: Rol.COLLECTOR,
          memberships: [],
        }),
      },
      item: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'suggestion-1',
          suggestionStatus: 'PENDING',
          rejectionReason: null,
        }),
      },
      auditLog: {
        create: auditCreate,
      },
    } as unknown as PrismaService;

    const service = new WikiSuggestionsAdminService(prisma);

    await expect(service.approveSuggestion('item', 'suggestion-1', 'actor-1')).rejects.toThrow(UnauthorizedException);
    expect(auditCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ action: 'WIKI_ADMIN_ACCESS_DENIED', entity: 'WikiSuggestion:item' }),
      }),
    );
  });

  it('allows moderation by SYSTEM actor role', async () => {
    const prisma = {
      actor: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'actor-system',
          role: Rol.SYSTEM,
          memberships: [],
        }),
      },
      item: {
        findUnique: jest
          .fn()
          .mockResolvedValueOnce({
            id: 'suggestion-1',
            suggestionStatus: 'PENDING',
            rejectionReason: null,
          })
          .mockResolvedValueOnce({
            id: 'suggestion-1',
            suggestionStatus: 'APPROVED',
            approvedBy: 'actor-system',
          }),
        update: jest.fn().mockResolvedValue({
          id: 'suggestion-1',
          suggestionStatus: 'APPROVED',
          approvedBy: 'actor-system',
        }),
      },
      auditLog: {
        create: jest.fn().mockResolvedValue({}),
      },
    } as unknown as PrismaService;

    const service = new WikiSuggestionsAdminService(prisma);

    await expect(service.approveSuggestion('item', 'suggestion-1', 'actor-system')).resolves.toBeTruthy();
    expect(prisma.item.update).toHaveBeenCalled();
  });

  it('emits security alert when denied attempts exceed threshold in window', async () => {
    const auditCreate = jest.fn().mockResolvedValue({});
    const prisma = {
      actor: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'actor-1',
          role: Rol.COLLECTOR,
          memberships: [],
        }),
      },
      item: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'suggestion-1',
          suggestionStatus: 'PENDING',
          rejectionReason: null,
        }),
      },
      auditLog: {
        create: auditCreate,
      },
    } as unknown as PrismaService;

    const service = new WikiSuggestionsAdminService(prisma);

    await expect(service.approveSuggestion('item', 'suggestion-1', 'actor-1')).rejects.toThrow(UnauthorizedException);
    await expect(service.approveSuggestion('item', 'suggestion-1', 'actor-1')).rejects.toThrow(UnauthorizedException);
    await expect(service.approveSuggestion('item', 'suggestion-1', 'actor-1')).rejects.toThrow(UnauthorizedException);

    const alertCalls = auditCreate.mock.calls.filter(
      (call) => call?.[0]?.data?.action === 'WIKI_ADMIN_SECURITY_ALERT',
    );
    expect(alertCalls).toHaveLength(1);
  });

  it('dispatches notification when denied burst alert is emitted and recipients are configured', async () => {
    process.env.WIKI_ADMIN_ALERT_RECIPIENT_IDS = 'admin-1,admin-2';

    const auditCreate = jest.fn().mockResolvedValue({});
    const prisma = {
      actor: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'actor-1',
          role: Rol.COLLECTOR,
          memberships: [],
        }),
      },
      item: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'suggestion-1',
          suggestionStatus: 'PENDING',
          rejectionReason: null,
        }),
      },
      auditLog: {
        create: auditCreate,
      },
    } as unknown as PrismaService;

    const service = new WikiSuggestionsAdminService(prisma);

    await expect(service.approveSuggestion('item', 'suggestion-1', 'actor-1')).rejects.toThrow(UnauthorizedException);
    await expect(service.approveSuggestion('item', 'suggestion-1', 'actor-1')).rejects.toThrow(UnauthorizedException);
    await expect(service.approveSuggestion('item', 'suggestion-1', 'actor-1')).rejects.toThrow(UnauthorizedException);
    await waitForBackgroundDispatch(400);

    expect(global.fetch as jest.Mock).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({
        method: 'POST',
        headers: expect.objectContaining({ 'x-system-key': 'wiki-system-key' }),
      }),
    );
  });

  it('retries notification dispatch on transient failure and succeeds', async () => {
    process.env.WIKI_ADMIN_ALERT_RECIPIENT_IDS = 'admin-1';
    process.env.WIKI_ADMIN_ALERT_MAX_RETRIES = '2';
    process.env.WIKI_ADMIN_ALERT_RETRY_BASE_MS = '1';

    const fetchMock = jest
      .fn()
      .mockResolvedValueOnce({ ok: false, status: 503, text: async () => 'temporary' } as Response)
      .mockResolvedValueOnce({ ok: false, status: 503, text: async () => 'temporary-2' } as Response)
      .mockResolvedValueOnce({ ok: true, status: 200, text: async () => '' } as Response);
    global.fetch = fetchMock;

    const auditCreate = jest.fn().mockResolvedValue({});
    const prisma = {
      actor: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'actor-1',
          role: Rol.COLLECTOR,
          memberships: [],
        }),
      },
      item: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'suggestion-1',
          suggestionStatus: 'PENDING',
          rejectionReason: null,
        }),
      },
      auditLog: {
        create: auditCreate,
      },
    } as unknown as PrismaService;

    const service = new WikiSuggestionsAdminService(prisma);

    await expect(service.approveSuggestion('item', 'suggestion-1', 'actor-1')).rejects.toThrow(UnauthorizedException);
    await expect(service.approveSuggestion('item', 'suggestion-1', 'actor-1')).rejects.toThrow(UnauthorizedException);
    await expect(service.approveSuggestion('item', 'suggestion-1', 'actor-1')).rejects.toThrow(UnauthorizedException);
    await waitForBackgroundDispatch(500);

    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it('uses recipient ids from SystemSetting when env recipients are empty', async () => {
    delete process.env.WIKI_ADMIN_ALERT_RECIPIENT_IDS;

    const fetchMock = jest.fn().mockResolvedValue({ ok: true, status: 200, text: async () => '' } as Response);
    global.fetch = fetchMock;

    const auditCreate = jest.fn().mockResolvedValue({});
    const prisma = {
      actor: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'actor-1',
          role: Rol.COLLECTOR,
          memberships: [],
        }),
      },
      item: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'suggestion-1',
          suggestionStatus: 'PENDING',
          rejectionReason: null,
        }),
      },
      systemSetting: {
        findUnique: jest.fn().mockImplementation(async ({ where }: { where: { key: string } }) => {
          if (where.key === 'wiki.admin.alert.recipient_ids') {
            return { value: 'db-admin-1,db-admin-2' };
          }
          return null;
        }),
      },
      auditLog: {
        create: auditCreate,
      },
    } as unknown as PrismaService;

    const service = new WikiSuggestionsAdminService(prisma);

    await expect(service.approveSuggestion('item', 'suggestion-1', 'actor-1')).rejects.toThrow(UnauthorizedException);
    await expect(service.approveSuggestion('item', 'suggestion-1', 'actor-1')).rejects.toThrow(UnauthorizedException);
    await expect(service.approveSuggestion('item', 'suggestion-1', 'actor-1')).rejects.toThrow(UnauthorizedException);
    await waitForBackgroundDispatch();

    const secondArg = fetchMock.mock.calls[0]?.[1] as { body?: string } | undefined;
    const payload = JSON.parse(String(secondArg?.body || '{}')) as { recipientIds?: string[] };
    expect(payload.recipientIds).toEqual(['db-admin-1', 'db-admin-2']);
  });

  it('suppresses alerts within cooldown window to prevent alert fatigue', async () => {
    process.env.WIKI_ADMIN_ALERT_RECIPIENT_IDS = 'admin-1';
    process.env.WIKI_ADMIN_ALERT_COOLDOWN_MS = '5000'; // 5 second cooldown (same as window for this test)

    const auditCreate = jest.fn().mockResolvedValue({});
    const fetchMock = jest.fn().mockResolvedValue({ ok: true, status: 200, text: async () => '' } as Response);
    global.fetch = fetchMock;

    const prisma = {
      actor: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'actor-1',
          role: Rol.COLLECTOR,
          memberships: [],
        }),
      },
      item: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'suggestion-1',
          suggestionStatus: 'PENDING',
          rejectionReason: null,
        }),
      },
      systemSetting: {
        findUnique: jest.fn().mockResolvedValue(null),
      },
      auditLog: {
        create: auditCreate,
      },
    } as unknown as PrismaService;

    const service = new WikiSuggestionsAdminService(prisma);

    // First burst: 3 denials -> alert emitted + dispatch
    await expect(service.approveSuggestion('item', 'suggestion-1', 'actor-1')).rejects.toThrow(UnauthorizedException);
    await expect(service.approveSuggestion('item', 'suggestion-1', 'actor-1')).rejects.toThrow(UnauthorizedException);
    await expect(service.approveSuggestion('item', 'suggestion-1', 'actor-1')).rejects.toThrow(UnauthorizedException);
    await waitForBackgroundDispatch();

    const firstAlertDispatches = fetchMock.mock.calls.length;
    expect(firstAlertDispatches).toBe(1);

    // Immediate denials 4-6: count resets after first alert, so these restart the counter
    // Even though they reach threshold again, cooldown prevents new dispatch
    await expect(service.approveSuggestion('item', 'suggestion-1', 'actor-1')).rejects.toThrow(UnauthorizedException);
    await expect(service.approveSuggestion('item', 'suggestion-1', 'actor-1')).rejects.toThrow(UnauthorizedException);
    await expect(service.approveSuggestion('item', 'suggestion-1', 'actor-1')).rejects.toThrow(UnauthorizedException);
    await waitForBackgroundDispatch();

    // Verify no new dispatch within cooldown window
    expect(fetchMock).toHaveBeenCalledTimes(firstAlertDispatches);

    // Verify cooldown and count reset were tracked in audit log
    const securityAlertAudits = auditCreate.mock.calls.filter(
      (call) => call?.[0]?.data?.action === 'WIKI_ADMIN_SECURITY_ALERT',
    );
    expect(securityAlertAudits).toHaveLength(1); // Only one alert emitted due to cooldown
  });
});
