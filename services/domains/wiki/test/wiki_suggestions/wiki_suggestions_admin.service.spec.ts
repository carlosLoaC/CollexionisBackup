import { BadRequestException, NotFoundException } from '@nestjs/common';
import { Rol, SuggestionStatus } from '@collexionis/lib/prisma-client';

jest.mock('../../src/audit/wiki-audit.util', () => ({
  writeWikiAudit: jest.fn().mockResolvedValue(undefined),
}));

jest.mock('../../src/wiki_suggestions/suggestion-similarity.util', () => ({
  evaluateSuggestionSimilarity: jest.fn().mockResolvedValue({
    highestScore: 0.12,
    autoApprove: true,
    decision: SuggestionStatus.APPROVED,
    matches: [],
  }),
}));

import { evaluateSuggestionSimilarity } from '../../src/wiki_suggestions/suggestion-similarity.util';
import { WikiSuggestionsAdminService } from '../../src/wiki_suggestions/wiki_suggestions_admin.service';
import { writeWikiAudit } from '../../src/audit/wiki-audit.util';

describe('WikiSuggestionsAdminService core flows', () => {
  const prisma = {
    actor: {
      findUnique: jest.fn(),
    },
    publisher: {
      findMany: jest.fn(),
      findUnique: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
    },
    collectionType: {
      findMany: jest.fn(),
      findUnique: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
    },
    collectionTag: {
      findMany: jest.fn(),
      findUnique: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
    },
    collection: {
      findMany: jest.fn(),
      findUnique: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
    },
    item: {
      findMany: jest.fn(),
      findUnique: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
    },
    itemVersion: {
      findMany: jest.fn(),
      findUnique: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
    },
    systemSetting: {
      findUnique: jest.fn(),
    },
    auditLog: {
      create: jest.fn().mockResolvedValue({}),
    },
  };

  let service: WikiSuggestionsAdminService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new WikiSuggestionsAdminService(prisma as never);
    (evaluateSuggestionSimilarity as jest.Mock).mockResolvedValue({
      highestScore: 0.12,
      autoApprove: true,
      decision: SuggestionStatus.APPROVED,
      matches: [],
    });

    prisma.actor.findUnique.mockResolvedValue({
      id: 'actor-system',
      role: Rol.SYSTEM,
      memberships: [],
    });
  });

  it('lists suggestions with paging', async () => {
    prisma.publisher.findMany.mockResolvedValue([
      {
        id: 'p1',
        name: 'Panini',
        suggestionStatus: SuggestionStatus.PENDING,
        suggestedBy: null,
        approvedBy: null,
        approvedAt: null,
        rejectionReason: null,
        similarityMatches: [],
        createdAt: new Date('2026-01-02'),
        updatedAt: new Date('2026-01-02'),
      },
      {
        id: 'p2',
        name: 'Topps',
        suggestionStatus: SuggestionStatus.PENDING,
        suggestedBy: null,
        approvedBy: null,
        approvedAt: null,
        rejectionReason: null,
        similarityMatches: [],
        createdAt: new Date('2026-01-01'),
        updatedAt: new Date('2026-01-01'),
      },
    ]);

    const result = await service.listSuggestions({
      entityType: 'publisher',
      page: 1,
      limit: 1,
    });

    expect(result.total).toBe(2);
    expect(result.items).toHaveLength(1);
    expect(result.items[0]).toEqual(expect.objectContaining({ id: 'p1', entityType: 'publisher' }));
  });

  it('lists suggestions across entity types and applies query filtering', async () => {
    prisma.publisher.findMany.mockResolvedValue([
      {
        id: 'pub1',
        name: 'Panini',
        suggestionStatus: SuggestionStatus.PENDING,
        suggestedBy: null,
        approvedBy: null,
        approvedAt: null,
        rejectionReason: null,
        similarityMatches: [],
        createdAt: new Date('2026-01-03'),
        updatedAt: new Date('2026-01-03'),
      },
    ]);
    prisma.collectionType.findMany.mockResolvedValue([
      {
        id: 'ct1',
        name: 'Album',
        suggestionStatus: SuggestionStatus.PENDING,
        suggestedBy: null,
        approvedBy: null,
        approvedAt: null,
        rejectionReason: null,
        similarityMatches: [],
        createdAt: new Date('2026-01-01'),
        updatedAt: new Date('2026-01-01'),
      },
    ]);
    prisma.collectionTag.findMany.mockResolvedValue([]);
    prisma.collection.findMany.mockResolvedValue([]);
    prisma.item.findMany.mockResolvedValue([]);
    prisma.itemVersion.findMany.mockResolvedValue([]);

    const result = await service.listSuggestions({ page: 1, limit: 10, query: 'pan' });

    expect(result.total).toBe(1);
    expect(result.items[0]).toEqual(expect.objectContaining({ id: 'pub1' }));
  });

  it('gets a suggestion by entity type and id', async () => {
    prisma.item.findUnique.mockResolvedValue({ id: 'i1', suggestionStatus: SuggestionStatus.PENDING });

    await expect(service.getSuggestion('item', 'i1')).resolves.toEqual(
      expect.objectContaining({ id: 'i1' }),
    );
  });

  it('throws not found when suggestion does not exist', async () => {
    prisma.item.findUnique.mockResolvedValue(null);

    await expect(service.getSuggestion('item', 'missing')).rejects.toBeInstanceOf(NotFoundException);
  });

  it('throws not found when approving missing suggestion', async () => {
    prisma.item.findUnique.mockResolvedValue(null);

    await expect(service.approveSuggestion('item', 'missing', 'actor-system')).rejects.toBeInstanceOf(NotFoundException);
  });

  it('approves and rejects suggestions', async () => {
    prisma.item.findUnique
      .mockResolvedValueOnce({ id: 'i1', suggestionStatus: SuggestionStatus.PENDING, rejectionReason: null })
      .mockResolvedValueOnce({ id: 'i1', suggestionStatus: SuggestionStatus.APPROVED });
    prisma.item.update.mockResolvedValue({ id: 'i1', suggestionStatus: SuggestionStatus.APPROVED });

    await expect(service.approveSuggestion('item', 'i1', 'actor-system')).resolves.toEqual(
      expect.objectContaining({ id: 'i1' }),
    );

    prisma.item.findUnique.mockResolvedValue({ id: 'i1', suggestionStatus: SuggestionStatus.PENDING, rejectionReason: null });
    prisma.item.update.mockResolvedValue({ id: 'i1', suggestionStatus: SuggestionStatus.REJECTED });

    await expect(service.rejectSuggestion('item', 'i1', 'actor-system', 'spam')).resolves.toEqual(
      expect.objectContaining({ id: 'i1' }),
    );
  });

  it('validates reject reason', async () => {
    await expect(service.rejectSuggestion('item', 'i1', 'actor-system', '   ')).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });

  it('fails approval on invalid transition', async () => {
    prisma.item.findUnique.mockResolvedValue({ id: 'i1', suggestionStatus: SuggestionStatus.MERGED, rejectionReason: null });

    await expect(service.approveSuggestion('item', 'i1', 'actor-system')).rejects.toBeInstanceOf(BadRequestException);
  });

  it('soft deletes and hard deletes suggestions', async () => {
    prisma.item.findUnique.mockResolvedValue({ id: 'i1', suggestionStatus: SuggestionStatus.PENDING });
    prisma.item.update.mockResolvedValue({ id: 'i1', suggestionStatus: SuggestionStatus.REJECTED });
    prisma.item.delete.mockResolvedValue({ id: 'i1' });

    await expect(service.deleteSuggestion('item', 'i1', 'actor-system', false)).resolves.toEqual(
      expect.objectContaining({ id: 'i1' }),
    );

    await expect(service.deleteSuggestion('item', 'i1', 'actor-system', true)).resolves.toEqual(
      expect.objectContaining({ id: 'i1' }),
    );
  });

  it('purges candidates in best-effort mode', async () => {
    prisma.publisher.findMany.mockResolvedValue([{ id: 'p1' }, { id: 'p2' }]);
    prisma.publisher.delete
      .mockResolvedValueOnce({ id: 'p1' })
      .mockRejectedValueOnce(new Error('locked'));

    const result = await service.purgeSuggestions({ entityTypes: ['publisher'], statuses: [SuggestionStatus.REJECTED] }, 'actor-system');

    expect(result.deleted).toBe(1);
    expect(result.byEntity.publisher).toBe(1);
  });

  it('uses default purge configuration when params are omitted', async () => {
    prisma.publisher.findMany.mockResolvedValue([{ id: 'p1' }]);
    prisma.collectionType.findMany.mockResolvedValue([]);
    prisma.collectionTag.findMany.mockResolvedValue([]);
    prisma.collection.findMany.mockResolvedValue([]);
    prisma.item.findMany.mockResolvedValue([]);
    prisma.itemVersion.findMany.mockResolvedValue([]);
    prisma.publisher.delete.mockResolvedValue({ id: 'p1' });

    const result = await service.purgeSuggestions({}, 'actor-system');

    expect(result.deleted).toBe(1);
    expect(result.statuses).toEqual([SuggestionStatus.REJECTED, SuggestionStatus.MERGED]);
  });

  it('rechecks similarity and updates status/matches', async () => {
    prisma.item.findUnique
      .mockResolvedValueOnce({ id: 'i1', name: 'Item 1', suggestionStatus: SuggestionStatus.PENDING })
      .mockResolvedValueOnce({ id: 'i2', name: 'Item 2', suggestionStatus: SuggestionStatus.PENDING });
    prisma.item.findMany.mockResolvedValue([{ id: 'i2', name: 'Item 2', suggestionStatus: SuggestionStatus.PENDING }]);
    prisma.item.update.mockResolvedValue({ id: 'i1', suggestionStatus: SuggestionStatus.APPROVED });

    const result = await service.recheckSimilarity('item', 'i1', 'actor-system');

    expect(prisma.item.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'i1' },
        data: expect.objectContaining({ suggestionStatus: SuggestionStatus.APPROVED }),
      }),
    );
    expect(result).toEqual(
      expect.objectContaining({
        highestScore: 0.12,
        autoApprove: true,
      }),
    );
  });

  it('rechecks similarity and throws when suggestion is missing', async () => {
    prisma.item.findUnique.mockResolvedValue(null);

    await expect(service.recheckSimilarity('item', 'missing', 'actor-system')).rejects.toBeInstanceOf(NotFoundException);
  });

  it('reads system settings defensively and parses positive ints', async () => {
    prisma.systemSetting = {
      findUnique: jest.fn()
        .mockResolvedValueOnce({ value: ' actor-1,actor-2 ' })
        .mockResolvedValueOnce({ value: 'CUSTOM_ALERT' })
        .mockResolvedValueOnce({ value: '/custom/url' })
        .mockResolvedValueOnce({ value: '999' })
        .mockResolvedValueOnce({ value: '-5' })
        .mockResolvedValueOnce({ value: 'abc' }),
    };

    const config = await (service as any).resolveAlertDispatchConfig();

    expect(config.recipientIds).toEqual(['actor-1', 'actor-2']);
    expect(config.notificationType).toBe('CUSTOM_ALERT');
    expect(config.actionUrl).toBe('/custom/url');
    expect(config.timeoutMs).toBe(999);
    expect(config.maxRetries).toBe(0);
    expect(config.retryBaseMs).toBeGreaterThan(0);
  });

  it('readSystemSettingString returns undefined on missing adapter or errors', async () => {
    expect(await (service as any).readSystemSettingString('missing')).toBeUndefined();

    prisma.systemSetting = {
      findUnique: jest.fn().mockRejectedValue(new Error('db down')),
    };

    expect(await (service as any).readSystemSettingString('missing')).toBeUndefined();
  });

  it('writes audit entries with normalized metadata and handles access issue path', async () => {
    await service.auditModerationAccessIssue({
      reason: 'INVALID_ACTOR_ID',
      actorId: ' actor-1 ',
      endpoint: 'approve',
      correlationId: ' corr-1 ',
      sourceIp: ' 10.0.0.1 ',
      userAgent: ' jest ',
      entityType: 'item',
      entityId: 'i1',
      metadata: { extra: true },
    });

    expect(writeWikiAudit).toHaveBeenCalledWith(
      prisma,
      expect.objectContaining({
        action: 'WIKI_ADMIN_ACCESS_DENIED',
        entity: 'WikiSuggestion:item',
        entityId: 'i1',
      }),
    );
  });

  it('covers private fetch/update/delete/purge/similarity branches for all entity types', async () => {
    const baseRow = {
      id: 'id-1',
      name: 'Name 1',
      versionName: 'Version 1',
      suggestionStatus: SuggestionStatus.PENDING,
      suggestedBy: null,
      approvedBy: null,
      approvedAt: null,
      rejectionReason: null,
      similarityMatches: [],
      createdAt: new Date('2026-01-01'),
      updatedAt: new Date('2026-01-01'),
    };

    prisma.publisher.findMany.mockResolvedValue([baseRow]);
    prisma.collectionType.findMany.mockResolvedValue([baseRow]);
    prisma.collectionTag.findMany.mockResolvedValue([baseRow]);
    prisma.collection.findMany.mockResolvedValue([baseRow]);
    prisma.item.findMany.mockResolvedValue([baseRow]);
    prisma.itemVersion.findMany.mockResolvedValue([{ ...baseRow, versionName: 'Version 1' }]);

    await expect((service as any).fetchEntitySuggestions('publisher', SuggestionStatus.PENDING, 'name')).resolves.toHaveLength(1);
    await expect((service as any).fetchEntitySuggestions('collectionType', SuggestionStatus.PENDING, 'name')).resolves.toHaveLength(1);
    await expect((service as any).fetchEntitySuggestions('collectionTag', SuggestionStatus.PENDING, 'name')).resolves.toHaveLength(1);
    await expect((service as any).fetchEntitySuggestions('collection', SuggestionStatus.PENDING, 'name')).resolves.toHaveLength(1);
    await expect((service as any).fetchEntitySuggestions('item', SuggestionStatus.PENDING, 'name')).resolves.toHaveLength(1);
    await expect((service as any).fetchEntitySuggestions('itemVersion', SuggestionStatus.PENDING, 'version')).resolves.toHaveLength(1);

    prisma.publisher.findUnique.mockResolvedValue({ id: 'p1' });
    prisma.collectionType.findUnique.mockResolvedValue({ id: 'ct1' });
    prisma.collectionTag.findUnique.mockResolvedValue({ id: 'tag1' });
    prisma.collection.findUnique.mockResolvedValue({ id: 'c1' });
    prisma.item.findUnique.mockResolvedValue({ id: 'i1' });
    prisma.itemVersion.findUnique.mockResolvedValue({ id: 'iv1' });

    await expect((service as any).findRawRecord('publisher', 'p1')).resolves.toEqual({ id: 'p1' });
    await expect((service as any).findRawRecord('collectionType', 'ct1')).resolves.toEqual({ id: 'ct1' });
    await expect((service as any).findRawRecord('collectionTag', 'tag1')).resolves.toEqual({ id: 'tag1' });
    await expect((service as any).findRawRecord('collection', 'c1')).resolves.toEqual({ id: 'c1' });
    await expect((service as any).findRawRecord('item', 'i1')).resolves.toEqual({ id: 'i1' });
    await expect((service as any).findRawRecord('itemVersion', 'iv1')).resolves.toEqual({ id: 'iv1' });

    prisma.publisher.update.mockResolvedValue({ id: 'p1', suggestionStatus: SuggestionStatus.APPROVED });
    prisma.collectionType.update.mockResolvedValue({ id: 'ct1', suggestionStatus: SuggestionStatus.APPROVED });
    prisma.collectionTag.update.mockResolvedValue({ id: 'tag1', suggestionStatus: SuggestionStatus.APPROVED });
    prisma.collection.update.mockResolvedValue({ id: 'c1', suggestionStatus: SuggestionStatus.APPROVED });
    prisma.item.update.mockResolvedValue({ id: 'i1', suggestionStatus: SuggestionStatus.APPROVED });
    prisma.itemVersion.update.mockResolvedValue({ id: 'iv1', suggestionStatus: SuggestionStatus.APPROVED });

    await expect((service as any).updateSuggestion('publisher', 'p1', { suggestionStatus: SuggestionStatus.APPROVED })).resolves.toEqual(expect.objectContaining({ id: 'p1' }));
    await expect((service as any).updateSuggestion('collectionType', 'ct1', { suggestionStatus: SuggestionStatus.APPROVED })).resolves.toEqual(expect.objectContaining({ id: 'ct1' }));
    await expect((service as any).updateSuggestion('collectionTag', 'tag1', { suggestionStatus: SuggestionStatus.APPROVED })).resolves.toEqual(expect.objectContaining({ id: 'tag1' }));
    await expect((service as any).updateSuggestion('collection', 'c1', { suggestionStatus: SuggestionStatus.APPROVED })).resolves.toEqual(expect.objectContaining({ id: 'c1' }));
    await expect((service as any).updateSuggestion('item', 'i1', { suggestionStatus: SuggestionStatus.APPROVED })).resolves.toEqual(expect.objectContaining({ id: 'i1' }));
    await expect((service as any).updateSuggestion('itemVersion', 'iv1', { suggestionStatus: SuggestionStatus.APPROVED })).resolves.toEqual(expect.objectContaining({ id: 'iv1' }));

    prisma.publisher.delete.mockResolvedValue({ id: 'p1' });
    prisma.collectionType.delete.mockResolvedValue({ id: 'ct1' });
    prisma.collectionTag.delete.mockResolvedValue({ id: 'tag1' });
    prisma.collection.delete.mockResolvedValue({ id: 'c1' });
    prisma.item.delete.mockResolvedValue({ id: 'i1' });
    prisma.itemVersion.delete.mockResolvedValue({ id: 'iv1' });

    await expect((service as any).hardDeleteSuggestion('publisher', 'p1')).resolves.toEqual({ id: 'p1' });
    await expect((service as any).hardDeleteSuggestion('collectionType', 'ct1')).resolves.toEqual({ id: 'ct1' });
    await expect((service as any).hardDeleteSuggestion('collectionTag', 'tag1')).resolves.toEqual({ id: 'tag1' });
    await expect((service as any).hardDeleteSuggestion('collection', 'c1')).resolves.toEqual({ id: 'c1' });
    await expect((service as any).hardDeleteSuggestion('item', 'i1')).resolves.toEqual({ id: 'i1' });
    await expect((service as any).hardDeleteSuggestion('itemVersion', 'iv1')).resolves.toEqual({ id: 'iv1' });

    const ids = [{ id: 'a' }, { id: 'b' }];
    prisma.publisher.findMany.mockResolvedValue(ids);
    prisma.collectionType.findMany.mockResolvedValue(ids);
    prisma.collectionTag.findMany.mockResolvedValue(ids);
    prisma.collection.findMany.mockResolvedValue(ids);
    prisma.item.findMany.mockResolvedValue(ids);
    prisma.itemVersion.findMany.mockResolvedValue(ids);

    await expect((service as any).findPurgeCandidates('publisher', [SuggestionStatus.REJECTED], new Date(), 10)).resolves.toEqual(['a', 'b']);
    await expect((service as any).findPurgeCandidates('collectionType', [SuggestionStatus.REJECTED], new Date(), 10)).resolves.toEqual(['a', 'b']);
    await expect((service as any).findPurgeCandidates('collectionTag', [SuggestionStatus.REJECTED], new Date(), 10)).resolves.toEqual(['a', 'b']);
    await expect((service as any).findPurgeCandidates('collection', [SuggestionStatus.REJECTED], new Date(), 10)).resolves.toEqual(['a', 'b']);
    await expect((service as any).findPurgeCandidates('item', [SuggestionStatus.REJECTED], new Date(), 10)).resolves.toEqual(['a', 'b']);
    await expect((service as any).findPurgeCandidates('itemVersion', [SuggestionStatus.REJECTED], new Date(), 10)).resolves.toEqual(['a', 'b']);

    prisma.publisher.findMany.mockResolvedValue([{ id: 'p1', name: 'Panini' }]);
    prisma.collectionType.findMany.mockResolvedValue([{ id: 'ct1', name: 'Album' }]);
    prisma.collectionTag.findMany.mockResolvedValue([{ id: 'tag1', name: 'Rookie' }]);
    prisma.collection.findMany.mockResolvedValue([{ id: 'c1', name: 'Set 1' }]);
    prisma.item.findMany.mockResolvedValue([{ id: 'i1', name: 'Item 1' }]);
    prisma.itemVersion.findMany.mockResolvedValue([{ id: 'iv1', versionName: 'V1' }]);

    await expect((service as any).fetchEntitySimilarityCandidates('publisher', 'x')).resolves.toEqual([
      expect.objectContaining({ id: 'p1', name: 'Panini' }),
    ]);
    await expect((service as any).fetchEntitySimilarityCandidates('collectionType', 'x')).resolves.toEqual([
      expect.objectContaining({ id: 'ct1', name: 'Album' }),
    ]);
    await expect((service as any).fetchEntitySimilarityCandidates('collectionTag', 'x')).resolves.toEqual([
      expect.objectContaining({ id: 'tag1', name: 'Rookie' }),
    ]);
    await expect((service as any).fetchEntitySimilarityCandidates('collection', 'x')).resolves.toEqual([
      expect.objectContaining({ id: 'c1', name: 'Set 1' }),
    ]);
    await expect((service as any).fetchEntitySimilarityCandidates('item', 'x')).resolves.toEqual([
      expect.objectContaining({ id: 'i1', name: 'Item 1' }),
    ]);
    await expect((service as any).fetchEntitySimilarityCandidates('itemVersion', 'x')).resolves.toEqual([
      expect.objectContaining({ id: 'iv1', name: 'V1' }),
    ]);
  });
});
