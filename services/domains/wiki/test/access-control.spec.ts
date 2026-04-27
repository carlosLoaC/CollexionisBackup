import { UnauthorizedException } from '@nestjs/common';
import { Request } from 'express';
import { WikiSuggestionsAdminController } from '../src/wiki_suggestions/wiki_suggestions_admin.controller';
import { WikiSuggestionsAdminService } from '../src/wiki_suggestions/wiki_suggestions_admin.service';

type RequestWithCorrelation = {
  headers?: Record<string, unknown>;
  ip?: string;
  socket?: { remoteAddress?: string };
  correlationId?: string;
};

describe('Wiki admin access control', () => {
  const originalSystemApiKey = process.env.SYSTEM_API_KEY;

  afterEach(() => {
    if (originalSystemApiKey === undefined) {
      delete process.env.SYSTEM_API_KEY;
    } else {
      process.env.SYSTEM_API_KEY = originalSystemApiKey;
    }
  });

  it('requires configured and valid system key for admin suggestion listing', async () => {
    const adminServiceMock = {
      listSuggestions: jest.fn(),
      auditModerationAccessIssue: jest.fn(),
    };
    const adminService = adminServiceMock as unknown as WikiSuggestionsAdminService;
    const controller = new WikiSuggestionsAdminController(adminService);

    const req = {
      headers: {
        'x-forwarded-for': '10.10.10.10',
        'user-agent': 'jest-agent',
      },
      correlationId: 'corr-1',
      ip: '127.0.0.1',
      socket: { remoteAddress: '127.0.0.1' },
    } as unknown as RequestWithCorrelation;
    const requestContext = req as unknown as Request & { correlationId?: string };

    delete process.env.SYSTEM_API_KEY;
    await expect(
      controller.list(undefined, undefined, undefined, requestContext, undefined, undefined, undefined, undefined),
    ).rejects.toThrow(
      'SYSTEM_API_KEY not configured',
    );

    process.env.SYSTEM_API_KEY = 'wiki-system-key';
    await expect(
      controller.list('wrong-key', undefined, undefined, requestContext, undefined, undefined, undefined, undefined),
    ).rejects.toThrow(
      UnauthorizedException,
    );
    expect(adminServiceMock.auditModerationAccessIssue).toHaveBeenCalledWith(
      expect.objectContaining({
        reason: 'INVALID_SYSTEM_KEY',
        endpoint: 'list',
        correlationId: 'corr-1',
        sourceIp: '10.10.10.10',
        userAgent: 'jest-agent',
      }),
    );

    await controller.list('wiki-system-key', undefined, undefined, requestContext, undefined, undefined, undefined, '1', '50');
    await controller.list(undefined, 'wiki-system-key', undefined, requestContext, undefined, undefined, undefined, '1', '50');
    await controller.list(undefined, undefined, 'wiki-system-key', requestContext, undefined, undefined, undefined, '1', '50');
    expect(adminService.listSuggestions).toHaveBeenCalled();
  });

  it('requires actorId for mutating admin suggestion actions', async () => {
    process.env.SYSTEM_API_KEY = 'wiki-system-key';
    const adminService = {
      approveSuggestion: jest.fn(),
      recheckSimilarity: jest.fn(),
      deleteSuggestion: jest.fn(),
      purgeSuggestions: jest.fn(),
      auditModerationAccessIssue: jest.fn(),
    } as unknown as WikiSuggestionsAdminService;
    const controller = new WikiSuggestionsAdminController(adminService);

    await expect(
      controller.approve('wiki-system-key', 'item', 's1', undefined, undefined, undefined, undefined),
    ).rejects.toThrow(
      'x-actor-id header is required',
    );
    await expect(
      controller.recheck('wiki-system-key', 'item', 's1', undefined, undefined, undefined, undefined),
    ).rejects.toThrow(
      'x-actor-id header is required',
    );
    await expect(
      controller.remove('wiki-system-key', 'item', 's1', undefined, undefined, undefined, 'false', undefined),
    ).rejects.toThrow(
      'x-actor-id header is required',
    );
    await expect(controller.purge('wiki-system-key', undefined, undefined, undefined, undefined, {})).rejects.toThrow(
      'x-actor-id header is required',
    );
  });
});
