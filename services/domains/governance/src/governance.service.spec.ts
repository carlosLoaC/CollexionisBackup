import {
    GovernanceEntityType,
    GovernanceSuggestionStatus,
    GovernanceVoteType,
} from '@collexionis/lib/enums';
import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { GovernanceSuggestionService } from './governance.service';
import { PrismaService } from './prisma.service';
import { PushSenderService } from './push-sender.service';

describe('GovernanceSuggestionService', () => {
  let service: GovernanceSuggestionService;
  let prismaService: PrismaService;

  const mockPrismaService = {
    suggestion: {
      create: jest.fn(),
      findUnique: jest.fn(),
      findMany: jest.fn(),
      update: jest.fn(),
      count: jest.fn(),
    },
    suggestionVote: {
      create: jest.fn(),
      findUnique: jest.fn(),
      findMany: jest.fn(),
      upsert: jest.fn(),
    },
    notification: {
      create: jest.fn(),
    },
    governanceAuditLog: {
      create: jest.fn(),
      findMany: jest.fn(),
    },
    auditLog: {
      create: jest.fn(),
    },
    collection: {
      findUnique: jest.fn(),
      update: jest.fn(),
    },
    item: {
      findUnique: jest.fn(),
      update: jest.fn(),
    },
    itemVersion: {
      findUnique: jest.fn(),
      update: jest.fn(),
    },
    publisher: {
      findUnique: jest.fn(),
      update: jest.fn(),
    },
    collectionType: {
      findUnique: jest.fn(),
      update: jest.fn(),
    },
    collectionTag: {
      findUnique: jest.fn(),
      update: jest.fn(),
    },
    collectionImage: {
      deleteMany: jest.fn(),
      createMany: jest.fn(),
    },
    itemImage: {
      deleteMany: jest.fn(),
      createMany: jest.fn(),
    },
    itemVersionImage: {
      deleteMany: jest.fn(),
      createMany: jest.fn(),
    },
  };

  const mockPushSenderService = {
    sendToActors: jest.fn(),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        GovernanceSuggestionService,
        {
          provide: PrismaService,
          useValue: mockPrismaService,
        },
        {
          provide: PushSenderService,
          useValue: mockPushSenderService,
        },
      ],
    }).compile();

    service = module.get<GovernanceSuggestionService>(GovernanceSuggestionService);
    prismaService = module.get<PrismaService>(PrismaService);

    jest.clearAllMocks();
  });

  describe('createSuggestion', () => {
    it('should create a suggestion with OPEN status', async () => {
      const mockSuggestion = {
        id: 'test-id-1',
        entityType: 'COLLECTION',
        tableName: 'Collection',
        fieldName: 'name',
        entityId: 'entity-1',
        oldValue: 'Old Name',
        newValue: 'New Name',
        proposedBy: 'user-1',
        status: GovernanceSuggestionStatus.OPEN,
        votesApprove: 0,
        votesReject: 0,
        createdAt: new Date(),
        closedAt: null,
        reasonRejection: null,
        appliedAt: null,
      };

      mockPrismaService.suggestion.create.mockResolvedValueOnce(mockSuggestion);
      mockPrismaService.suggestion.update.mockResolvedValueOnce({
        ...mockSuggestion,
        status: GovernanceSuggestionStatus.PENDING_COMMUNITY,
      });
      mockPrismaService.governanceAuditLog.create.mockResolvedValueOnce({});
      jest.spyOn(service as any, 'resolveAudienceForSuggestion').mockResolvedValueOnce({
        eligibleVoterIds: new Set(['user-2']),
        publisherReviewerId: null,
      });
      jest.spyOn(service as any, 'notifyEligibleVotersOfSuggestion').mockResolvedValueOnce(undefined);

      const result = await service.createSuggestion(
        {
          EntityType: GovernanceEntityType.COLLECTION,
          TableName: 'Collection',
          FieldName: 'name',
          EntityId: 'entity-1',
          OldValue: 'Old Name',
          NewValue: 'New Name',
        },
        'user-1',
      );

      expect(result).toBeDefined();
      expect(result.Status).toBe(GovernanceSuggestionStatus.PENDING_COMMUNITY);
      expect(mockPrismaService.suggestion.create).toHaveBeenCalledWith({
        data: {
          entityType: GovernanceEntityType.COLLECTION,
          tableName: 'Collection',
          fieldName: 'name',
          entityId: 'entity-1',
          oldValue: 'Old Name',
          newValue: 'New Name',
          proposedBy: 'user-1',
          status: GovernanceSuggestionStatus.OPEN,
          votesApprove: 0,
          votesReject: 0,
        },
      });
    });

    it('auto-approves none-like values and retries without payload when schema is outdated', async () => {
      const createdSuggestion = {
        id: 'auto-1',
        entityType: GovernanceEntityType.COLLECTION,
        tableName: 'Collection',
        fieldName: 'name',
        entityId: 'entity-1',
        oldValue: 'none',
        newValue: 'Panini',
        proposedBy: 'user-1',
        status: GovernanceSuggestionStatus.OPEN,
        votesApprove: 0,
        votesReject: 0,
        createdAt: new Date(),
        closedAt: null,
        reasonRejection: null,
        appliedAt: null,
      };

      mockPrismaService.suggestion.create
        .mockRejectedValueOnce(new Error('column payload does not exist'))
        .mockResolvedValueOnce(createdSuggestion);
      mockPrismaService.suggestion.findUnique.mockResolvedValueOnce({
        ...createdSuggestion,
        status: GovernanceSuggestionStatus.APPROVED,
      });
      const closeSpy = jest.spyOn(service as any, 'closeSuggestion').mockResolvedValue(undefined);

      const result = await service.createSuggestion(
        {
          EntityType: GovernanceEntityType.COLLECTION,
          TableName: 'Collection',
          FieldName: 'name',
          EntityId: 'entity-1',
          OldValue: 'none',
          NewValue: 'Panini',
          Payload: { anything: true } as any,
        },
        'user-1',
      );

      expect(mockPrismaService.suggestion.create).toHaveBeenCalledTimes(2);
      expect(closeSpy).toHaveBeenCalledWith(
        expect.objectContaining({ id: 'auto-1' }),
        GovernanceSuggestionStatus.APPROVED,
        null,
        expect.objectContaining({ closureReason: 'AUTO_APPROVED_FROM_NONE' }),
      );
      expect(result.Status).toBe(GovernanceSuggestionStatus.APPROVED);
    });

    it('routes to publisher review when a publisher reviewer is available', async () => {
      const createdSuggestion = {
        id: 'pub-1',
        entityType: GovernanceEntityType.COLLECTION,
        tableName: 'Collection',
        fieldName: 'name',
        entityId: 'entity-1',
        oldValue: 'Old Name',
        newValue: 'New Name',
        proposedBy: 'user-1',
        status: GovernanceSuggestionStatus.OPEN,
        votesApprove: 0,
        votesReject: 0,
        createdAt: new Date(),
        closedAt: null,
        reasonRejection: null,
        appliedAt: null,
      };

      mockPrismaService.suggestion.create.mockResolvedValueOnce(createdSuggestion);
      mockPrismaService.suggestion.update.mockResolvedValueOnce({
        ...createdSuggestion,
        status: GovernanceSuggestionStatus.PENDING_PUBLISHER,
      });
      jest.spyOn(service as any, 'resolveAudienceForSuggestion').mockResolvedValueOnce({
        eligibleVoterIds: new Set(['user-2']),
        publisherReviewerId: 'publisher-actor',
      });
      const dispatchSpy = jest.spyOn(service as any, 'dispatchNotificationEvent').mockResolvedValue(undefined);

      const result = await service.createSuggestion(
        {
          EntityType: GovernanceEntityType.COLLECTION,
          TableName: 'Collection',
          FieldName: 'name',
          EntityId: 'entity-1',
          OldValue: 'Old Name',
          NewValue: 'New Name',
        },
        'user-1',
      );

      expect(dispatchSpy).toHaveBeenCalledWith(
        expect.objectContaining({ recipientIds: ['publisher-actor'] }),
      );
      expect(result.Status).toBe(GovernanceSuggestionStatus.PENDING_PUBLISHER);
    });
  });

  describe('voteOnSuggestion', () => {
    it('should create a vote and update vote counts', async () => {
      const suggestionId = 'suggestion-1';
      const voterId = 'user-2';

      const mockSuggestion = {
        id: suggestionId,
        entityType: 'COLLECTION',
        tableName: 'Collection',
        fieldName: 'name',
        entityId: 'entity-1',
        oldValue: 'Old',
        newValue: 'New',
        proposedBy: 'user-1',
        status: GovernanceSuggestionStatus.OPEN,
        votesApprove: 0,
        votesReject: 0,
        createdAt: new Date(),
        closedAt: null,
        reasonRejection: null,
        appliedAt: null,
        votes: [],
      };

      const mockVote = {
        id: 'vote-1',
        suggestionId,
        voterId,
        voteType: GovernanceVoteType.APPROVE,
        reasoning: 'Good idea',
        votedAt: new Date(),
      };

      mockPrismaService.suggestion.findUnique.mockResolvedValueOnce({
        ...mockSuggestion,
        status: GovernanceSuggestionStatus.PENDING_PUBLISHER,
      });
      mockPrismaService.suggestionVote.create.mockResolvedValueOnce(mockVote);
      mockPrismaService.suggestion.update.mockResolvedValueOnce({
        ...mockSuggestion,
        status: GovernanceSuggestionStatus.APPROVED,
      });
      mockPrismaService.notification.create.mockResolvedValueOnce({});
      mockPrismaService.governanceAuditLog.create.mockResolvedValue({});
      mockPrismaService.auditLog.create.mockResolvedValue({});
      jest.spyOn(service as any, 'resolveAudienceForSuggestion').mockResolvedValueOnce({
        eligibleVoterIds: new Set(['user-2']),
        publisherReviewerId: voterId,
      });
      jest.spyOn(service as any, 'applyApprovedSuggestionChange').mockResolvedValue(undefined);
      jest.spyOn(service as any, 'dispatchNotificationEvent').mockResolvedValue(undefined);
      jest.spyOn(service as any, 'resolveSuggestionDisplay').mockResolvedValue({ entityLabel: 'Collection', entityName: 'Test' });

      const result = await service.voteOnSuggestion(
        suggestionId,
        voterId,
        {
          VoteType: GovernanceVoteType.APPROVE,
          Reasoning: 'Good idea',
        },
      );

      expect(result).toBeDefined();
      expect(result.success).toBe(true);
      expect(result.vote.voteType).toBe(GovernanceVoteType.APPROVE);
      expect(result.status).toBe(GovernanceSuggestionStatus.APPROVED);
      expect(mockPrismaService.suggestionVote.create).toHaveBeenCalled();
      expect(mockPrismaService.suggestion.update).toHaveBeenCalled();
    });

    it('should throw when suggestion not found', async () => {
      mockPrismaService.suggestion.findUnique.mockResolvedValueOnce(null);

      await expect(
        service.voteOnSuggestion('non-existent', 'user-1', {
          VoteType: GovernanceVoteType.APPROVE,
        }),
      ).rejects.toThrow(NotFoundException);
    });

    it('should throw when suggestion is closed', async () => {
      const mockSuggestion = {
        id: 'suggestion-1',
        status: GovernanceSuggestionStatus.APPROVED,
        votes: [],
        proposedBy: 'other-user',
      };

      mockPrismaService.suggestion.findUnique.mockResolvedValueOnce(mockSuggestion);

      await expect(
        service.voteOnSuggestion('suggestion-1', 'user-1', {
          VoteType: GovernanceVoteType.APPROVE,
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('should reject creator, duplicate and ineligible community votes', async () => {
      const suggestion = {
        id: 'suggestion-1',
        entityType: GovernanceEntityType.COLLECTION,
        tableName: 'Collection',
        fieldName: 'name',
        entityId: 'entity-1',
        oldValue: 'Old',
        newValue: 'New',
        proposedBy: 'user-1',
        status: GovernanceSuggestionStatus.PENDING_COMMUNITY,
        votesApprove: 0,
        votesReject: 0,
      };

      mockPrismaService.suggestion.findUnique.mockResolvedValueOnce(suggestion);
      await expect(
        service.voteOnSuggestion('suggestion-1', 'user-1', { VoteType: GovernanceVoteType.APPROVE }),
      ).rejects.toThrow(ForbiddenException);

      mockPrismaService.suggestion.findUnique.mockResolvedValueOnce(suggestion);
      mockPrismaService.suggestionVote.findUnique.mockResolvedValueOnce({ id: 'vote-1' });
      await expect(
        service.voteOnSuggestion('suggestion-1', 'user-2', { VoteType: GovernanceVoteType.APPROVE }),
      ).rejects.toThrow(ForbiddenException);

      mockPrismaService.suggestion.findUnique.mockResolvedValueOnce(suggestion);
      mockPrismaService.suggestionVote.findUnique.mockResolvedValueOnce(null);
      jest.spyOn(service as any, 'resolveAudienceForSuggestion').mockResolvedValueOnce({
        eligibleVoterIds: new Set(['other-user']),
        publisherReviewerId: null,
      });
      await expect(
        service.voteOnSuggestion('suggestion-1', 'user-2', { VoteType: GovernanceVoteType.APPROVE }),
      ).rejects.toThrow(ForbiddenException);
    });
  });

  describe('evaluateCommunityVote', () => {
    it('approves when the approval threshold is reached', async () => {
      mockPrismaService.suggestion.findUnique.mockResolvedValueOnce({
        id: 's1',
        status: GovernanceSuggestionStatus.PENDING_COMMUNITY,
        votesApprove: 2,
        votesReject: 0,
        proposedBy: 'user-1',
        entityType: GovernanceEntityType.COLLECTION,
        tableName: 'Collection',
        fieldName: 'name',
        entityId: 'c1',
      });
      jest.spyOn(service as any, 'getGovernanceConfig').mockResolvedValueOnce({
        voteThresholdPercentage: 60,
        voteRejectionThresholdPercentage: 35,
        voteMinimumRequired: 3,
        suggestionExpiryMinutes: 5,
        systemReviewExpiryMinutes: 10,
        expertReviewExpiryMinutes: 15,
      });
      jest.spyOn(service as any, 'resolveAudienceForSuggestion').mockResolvedValueOnce({
        eligibleVoterIds: new Set(['u2', 'u3']),
        publisherReviewerId: null,
      });
      const closeSpy = jest.spyOn(service as any, 'closeSuggestion').mockResolvedValue(undefined);
      const auditSpy = jest.spyOn(service as any, 'writeGovernanceAuditEntry').mockResolvedValue(undefined);

      await service.evaluateCommunityVote('s1');

      expect(auditSpy).toHaveBeenCalledWith(expect.objectContaining({ eventType: 'COMMUNITY_THRESHOLD_REACHED' }));
      expect(closeSpy).toHaveBeenCalledWith(
        expect.objectContaining({ id: 's1' }),
        GovernanceSuggestionStatus.APPROVED,
        null,
        expect.objectContaining({ closureReason: 'COMMUNITY_APPROVAL_THRESHOLD' }),
      );
    });

    it('rejects when the rejection threshold is reached', async () => {
      mockPrismaService.suggestion.findUnique.mockResolvedValueOnce({
        id: 's2',
        status: GovernanceSuggestionStatus.PENDING_COMMUNITY,
        votesApprove: 0,
        votesReject: 2,
        proposedBy: 'user-1',
        entityType: GovernanceEntityType.COLLECTION,
        tableName: 'Collection',
        fieldName: 'name',
        entityId: 'c1',
      });
      jest.spyOn(service as any, 'getGovernanceConfig').mockResolvedValueOnce({
        voteThresholdPercentage: 90,
        voteRejectionThresholdPercentage: 35,
        voteMinimumRequired: 1,
        suggestionExpiryMinutes: 5,
        systemReviewExpiryMinutes: 10,
        expertReviewExpiryMinutes: 15,
      });
      jest.spyOn(service as any, 'resolveAudienceForSuggestion').mockResolvedValueOnce({
        eligibleVoterIds: new Set(['u2', 'u3']),
        publisherReviewerId: null,
      });
      const closeSpy = jest.spyOn(service as any, 'closeSuggestion').mockResolvedValue(undefined);

      await service.evaluateCommunityVote('s2');

      expect(closeSpy).toHaveBeenCalledWith(
        expect.objectContaining({ id: 's2' }),
        GovernanceSuggestionStatus.REJECTED,
        expect.stringContaining('Aprobación'),
        expect.objectContaining({ closureReason: 'COMMUNITY_REJECTION_THRESHOLD' }),
      );
    });

    it('rejects when everyone voted without reaching a threshold', async () => {
      mockPrismaService.suggestion.findUnique.mockResolvedValueOnce({
        id: 's3',
        status: GovernanceSuggestionStatus.PENDING_COMMUNITY,
        votesApprove: 1,
        votesReject: 1,
        proposedBy: 'user-1',
        entityType: GovernanceEntityType.COLLECTION,
        tableName: 'Collection',
        fieldName: 'name',
        entityId: 'c1',
      });
      jest.spyOn(service as any, 'getGovernanceConfig').mockResolvedValueOnce({
        voteThresholdPercentage: 80,
        voteRejectionThresholdPercentage: 80,
        voteMinimumRequired: 1,
        suggestionExpiryMinutes: 5,
        systemReviewExpiryMinutes: 10,
        expertReviewExpiryMinutes: 15,
      });
      jest.spyOn(service as any, 'resolveAudienceForSuggestion').mockResolvedValueOnce({
        eligibleVoterIds: new Set(['u2']),
        publisherReviewerId: null,
      });
      const closeSpy = jest.spyOn(service as any, 'closeSuggestion').mockResolvedValue(undefined);

      await service.evaluateCommunityVote('s3');

      expect(closeSpy).toHaveBeenCalledWith(
        expect.objectContaining({ id: 's3' }),
        GovernanceSuggestionStatus.REJECTED,
        expect.stringContaining('Cierre por votación completa'),
        expect.objectContaining({ closureReason: 'COMMUNITY_FULL_VOTE_NO_THRESHOLD' }),
      );
    });
  });

  describe('getSuggestionDetail', () => {
    it('should return suggestion with vote counts', async () => {
      const mockSuggestion = {
        id: 'suggestion-1',
        entityType: GovernanceEntityType.COLLECTION,
        tableName: 'Collection',
        fieldName: 'name',
        entityId: 'entity-1',
        oldValue: 'Old',
        newValue: 'New',
        proposedBy: 'user-1',
        createdAt: new Date(),
        closedAt: null,
        status: GovernanceSuggestionStatus.OPEN,
        votesApprove: 5,
        votesReject: 2,
        reasonRejection: null,
        appliedAt: null,
        votes: [
          {
            id: 'vote-1',
            voterId: 'user-2',
            voteType: GovernanceVoteType.APPROVE,
            reasoning: null,
            votedAt: new Date(),
          },
        ],
      };

      mockPrismaService.suggestion.findUnique.mockResolvedValueOnce(mockSuggestion);

      const result = await service.getSuggestionDetail('suggestion-1');

      expect(result).toBeDefined();
      expect(result.votedBy).toEqual(['user-2']);
      expect(result.votes).toHaveLength(1);
      expect(result.votes[0].voteType).toBe(GovernanceVoteType.APPROVE);
    });

    it('should throw when suggestion not found', async () => {
      mockPrismaService.suggestion.findUnique.mockResolvedValueOnce(null);

      await expect(service.getSuggestionDetail('non-existent')).rejects.toThrow(NotFoundException);
    });
  });

  describe('getSuggestions', () => {
    it('should return suggestions list', async () => {
      const mockSuggestions = [
        {
          id: '1',
          entityType: GovernanceEntityType.COLLECTION,
          tableName: 'Collection',
          fieldName: 'name',
          entityId: 'entity-1',
          oldValue: 'a',
          newValue: 'b',
          proposedBy: 'user-1',
          createdAt: new Date(),
          closedAt: null,
          status: GovernanceSuggestionStatus.OPEN,
          votesApprove: 3,
          votesReject: 1,
          reasonRejection: null,
          appliedAt: null,
        },
        {
          id: '2',
          entityType: GovernanceEntityType.ITEM,
          tableName: 'Item',
          fieldName: 'description',
          entityId: 'entity-2',
          oldValue: 'x',
          newValue: 'y',
          proposedBy: 'user-2',
          createdAt: new Date(),
          closedAt: null,
          status: GovernanceSuggestionStatus.OPEN,
          votesApprove: 2,
          votesReject: 0,
          reasonRejection: null,
          appliedAt: null,
        },
      ];

      mockPrismaService.suggestion.findMany.mockResolvedValueOnce(mockSuggestions);

      const result = await service.getSuggestions();

      expect(result).toHaveLength(2);
      expect(result[0].Votes.Approve).toBe(3);
      expect(result[0].Votes.Total).toBe(4);
      expect(mockPrismaService.suggestion.findMany).toHaveBeenCalled();
    });

    it('applies paging and filter bounds', async () => {
      mockPrismaService.suggestion.findMany.mockResolvedValueOnce([]);

      await service.getSuggestions({ page: 0, limit: 999, entityId: 'entity-1' });

      expect(mockPrismaService.suggestion.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({ entityId: 'entity-1' }),
          skip: 0,
          take: 200,
        }),
      );
    });
  });

  describe('additional public flows', () => {
    it('builds actionable voting feed for actor', async () => {
      mockPrismaService.suggestion.findMany.mockResolvedValueOnce([
        {
          id: 's1',
          entityType: GovernanceEntityType.COLLECTION,
          entityId: 'c1',
          tableName: 'Collection',
          fieldName: 'name',
          oldValue: 'Old',
          newValue: 'New',
          proposedBy: 'other-user',
          createdAt: new Date('2026-01-01'),
          closedAt: null,
          status: GovernanceSuggestionStatus.PENDING_COMMUNITY,
          votesApprove: 1,
          votesReject: 0,
          reasonRejection: null,
          appliedAt: null,
          votes: [],
        },
      ]);
      jest.spyOn(service as any, 'resolveRelevantEntityIdsForActor').mockResolvedValueOnce({
        collectionIds: ['c1'],
        itemIds: [],
        itemVersionIds: [],
      });
      jest.spyOn(service as any, 'resolveAudienceForSuggestion').mockResolvedValueOnce({
        eligibleVoterIds: new Set(['user-1']),
        publisherReviewerId: null,
      });
      jest.spyOn(service as any, 'resolveSuggestionDisplay').mockResolvedValueOnce({
        entityLabel: 'Colección',
        entityName: 'Panini',
        entityImageUrl: null,
      });

      const result = await service.getVotingFeedForActor('user-1', { actionableOnly: true, limit: 25 });

      expect(result).toHaveLength(1);
      expect(result[0]).toEqual(expect.objectContaining({ canVote: true, entityName: 'Panini' }));
    });

    it('returns suggestion audit trail with parsed actor/details', async () => {
      mockPrismaService.suggestion.findUnique.mockResolvedValueOnce({
        id: 's1',
        status: GovernanceSuggestionStatus.APPROVED,
        entityType: GovernanceEntityType.COLLECTION,
        entityId: 'c1',
        fieldName: 'name',
        oldValue: 'Old',
        newValue: 'New',
      });
      mockPrismaService.governanceAuditLog.findMany.mockResolvedValueOnce([
        {
          id: 'log-1',
          suggestionId: 's1',
          action: 'CHANGE_APPLIED',
          actor: 'actor-1',
          details: JSON.stringify({ eventType: 'CHANGE_APPLIED', actorType: 'USER', decisionSource: 'USER_ACTION' }),
          timestamp: new Date('2026-01-01T00:00:00Z'),
        },
      ]);
      jest.spyOn(service as any, 'resolveSuggestionDisplay').mockResolvedValueOnce({
        entityLabel: 'Colección',
        entityName: 'Panini',
        entityImageUrl: null,
      });

      const result = await service.getSuggestionAuditTrail('s1', { page: 1, limit: 10 });

      expect(result.Items[0]).toEqual(
        expect.objectContaining({
          SuggestionId: 's1',
          Actor: expect.objectContaining({ Id: 'actor-1', Type: 'USER' }),
        }),
      );
    });

    it('returns empty audit feed when actor has no relevant suggestions', async () => {
      jest.spyOn(service as any, 'resolveRelevantEntityIdsForActor').mockResolvedValueOnce({
        collectionIds: [],
        itemIds: [],
        itemVersionIds: [],
      });
      mockPrismaService.suggestion.findMany.mockResolvedValueOnce([]);

      const result = await service.getAuditFeedForActor('user-1');

      expect(result).toEqual({ Items: [], Page: 1, Limit: 80, HasMore: false });
    });

    it('returns deduplicated approved audit feed entries', async () => {
      jest.spyOn(service as any, 'resolveRelevantEntityIdsForActor').mockResolvedValueOnce({
        collectionIds: ['c1'],
        itemIds: [],
        itemVersionIds: [],
      });
      mockPrismaService.suggestion.findMany.mockResolvedValueOnce([
        {
          id: 's1',
          status: GovernanceSuggestionStatus.APPROVED,
          entityType: GovernanceEntityType.COLLECTION,
          entityId: 'c1',
          fieldName: 'name',
          oldValue: 'Old',
          newValue: 'New',
          proposedBy: 'user-1',
        },
      ]);
      mockPrismaService.governanceAuditLog.findMany.mockResolvedValueOnce([
        {
          id: 'log-1',
          suggestionId: 's1',
          action: 'SUGGESTION_CLOSED',
          actor: 'SYSTEM',
          details: JSON.stringify({ eventType: 'SUGGESTION_CLOSED' }),
          timestamp: new Date('2026-01-01T00:00:00Z'),
        },
        {
          id: 'log-2',
          suggestionId: 's1',
          action: 'CHANGE_APPLIED',
          actor: 'SYSTEM',
          details: JSON.stringify({ eventType: 'CHANGE_APPLIED' }),
          timestamp: new Date('2026-01-02T00:00:00Z'),
        },
      ]);
      jest.spyOn(service as any, 'resolveSuggestionDisplay').mockResolvedValueOnce({
        entityLabel: 'Colección',
        entityName: 'Panini',
        entityImageUrl: null,
      });

      const result = await service.getAuditFeedForActor('user-1', { approvedOnly: true });

      expect(result.Items).toHaveLength(1);
      expect(result.Items[0].Action).toBe('CHANGE_APPLIED');
    });

    it('handles system and expert decisions plus queues', async () => {
      mockPrismaService.suggestion.findUnique
        .mockResolvedValueOnce({ id: 's1', proposedBy: 'user-1', entityType: GovernanceEntityType.COLLECTION, fieldName: 'name', status: GovernanceSuggestionStatus.PENDING_SYSTEM })
        .mockResolvedValueOnce({ id: 's2', proposedBy: 'user-1', entityType: GovernanceEntityType.COLLECTION, fieldName: 'name', status: GovernanceSuggestionStatus.PENDING_SYSTEM, votesApprove: 0, votesReject: 0, tableName: 'Collection', entityId: 'c1' })
        .mockResolvedValueOnce({ id: 's3', proposedBy: 'user-1', entityType: GovernanceEntityType.COLLECTION, fieldName: 'name', status: GovernanceSuggestionStatus.PENDING_EXPERT, votesApprove: 0, votesReject: 0, tableName: 'Collection', entityId: 'c1' });
      mockPrismaService.suggestion.update.mockResolvedValue({});
      mockPrismaService.suggestion.findMany
        .mockResolvedValueOnce([{ id: 'q1', status: GovernanceSuggestionStatus.PENDING_SYSTEM, votesApprove: 0, votesReject: 0 }])
        .mockResolvedValueOnce([{ id: 'q2', status: GovernanceSuggestionStatus.PENDING_EXPERT, votesApprove: 0, votesReject: 0 }]);

      const dispatchSpy = jest.spyOn(service as any, 'dispatchNotificationEvent').mockResolvedValue(undefined);
      const closeSpy = jest.spyOn(service as any, 'closeSuggestion').mockResolvedValue(undefined);

      await expect(service.systemDecide('s1', 'actor-1', 'ESCALATE_EXPERT')).resolves.toBeUndefined();
      expect(dispatchSpy).toHaveBeenCalled();

      await expect(service.systemDecide('s2', 'actor-1', 'APPROVE')).resolves.toBeUndefined();
      await expect(service.expertDecide('s3', 'expert-1', 'REJECT', 'bad')).resolves.toBeUndefined();
      expect(closeSpy).toHaveBeenCalledTimes(2);

      await expect(service.getSystemReviewQueue({ page: 2, limit: 5 })).resolves.toHaveLength(1);
      await expect(service.getExpertReviewQueue({ page: 1, limit: 5 })).resolves.toHaveLength(1);
    });

    it('rejects invalid decision states and escalates expired suggestions', async () => {
      mockPrismaService.suggestion.findUnique
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce({ id: 's2', status: GovernanceSuggestionStatus.OPEN })
        .mockResolvedValueOnce({ id: 's3', status: GovernanceSuggestionStatus.OPEN });
      const reconcileSpy = jest.spyOn(service, 'reconcileSuggestionLifecycle').mockResolvedValue({
        communityToSystem: 4,
        systemToExpert: 0,
        expertClosedRejected: 0,
      });

      await expect(service.systemDecide('missing', 'actor', 'APPROVE')).rejects.toThrow(NotFoundException);
      await expect(service.systemDecide('s2', 'actor', 'APPROVE')).rejects.toThrow(BadRequestException);
      await expect(service.expertDecide('s3', 'actor', 'APPROVE')).rejects.toThrow(BadRequestException);
      await expect(service.escalateExpiredToSystem(9, 2)).resolves.toBe(4);
      expect(reconcileSpy).toHaveBeenCalledWith({ communityExpiryMinutes: 9, legacyCommunityExpiryDays: 2 });
    });
  });
});

describe('GovernanceSuggestionService helpers', () => {
  let service: GovernanceSuggestionService;
  const originalFetch = global.fetch;

  const mockPrismaService: any = {
    suggestion: { findMany: jest.fn(), findUnique: jest.fn(), update: jest.fn(), create: jest.fn() },
    suggestionVote: { findMany: jest.fn(), create: jest.fn(), upsert: jest.fn(), findUnique: jest.fn() },
    governanceAuditLog: { create: jest.fn(), findMany: jest.fn() },
    auditLog: { create: jest.fn() },
    userCollection: { findMany: jest.fn() },
    userItem: { findMany: jest.fn() },
    userItemVersion: { findMany: jest.fn() },
    actor: { findUnique: jest.fn(), findFirst: jest.fn() },
    collection: { findUnique: jest.fn(), findMany: jest.fn(), update: jest.fn() },
    item: { findUnique: jest.fn(), findMany: jest.fn(), update: jest.fn() },
    itemVersion: { findUnique: jest.fn(), findMany: jest.fn(), update: jest.fn() },
    publisher: { findUnique: jest.fn(), update: jest.fn() },
    collectionType: { findUnique: jest.fn(), update: jest.fn() },
    collectionTag: { findUnique: jest.fn(), update: jest.fn() },
    collectionImage: { deleteMany: jest.fn(), createMany: jest.fn() },
    itemImage: { deleteMany: jest.fn(), createMany: jest.fn() },
    itemVersionImage: { deleteMany: jest.fn(), createMany: jest.fn() },
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        GovernanceSuggestionService,
        { provide: PrismaService, useValue: mockPrismaService },
        { provide: PushSenderService, useValue: { sendToActors: jest.fn() } },
      ],
    }).compile();

    service = module.get<GovernanceSuggestionService>(GovernanceSuggestionService);
    global.fetch = jest.fn();
    jest.clearAllMocks();
  });

  afterEach(() => {
    global.fetch = originalFetch;
  });

  it('evaluates none-like values and parses audit details', () => {
    const asAny = service as any;

    expect(asAny.isNoneLike('none')).toBe(true);
    expect(asAny.isNoneLike('value')).toBe(false);
    expect(asAny.shouldAutoApproveFromNone('none', 'new')).toBe(true);
    expect(asAny.parseAuditDetails('{"a":1}')).toEqual({ a: 1 });
    expect(asAny.parseAuditDetails('not-json')).toEqual({ raw: 'not-json' });
    expect(asAny.resolveCentralAuditActorId('actor-1', 'USER')).toBe('actor-1');
    expect(asAny.resolveCentralAuditActorId('SYSTEM', 'SYSTEM')).toBeNull();
  });

  it('describes create failures and field/value helpers', () => {
    const asAny = service as any;

    expect(asAny.isMissingPayloadColumnError(new Error('column payload does not exist'))).toBe(true);
    expect(asAny.describeSuggestionCreateFailure(new Error('column payload does not exist'))).toContain('payload column');
    expect(asAny.describeSuggestionCreateFailure(new Error('Invalid `this.prisma.suggestion.create()`'))).toContain('Invalid suggestion payload');
    expect(asAny.describeSuggestionCreateFailure(new Error('other'))).toBe('Failed to create suggestion');

    expect(asAny.humanizeFieldName('imageUrl')).toBe('URL de imagen');
    expect(asAny.humanizeFieldName('totalItems')).toBe('Total de items');
    expect(asAny.parseSuggestionValue('totalItems', '15')).toBe(15);
    expect(asAny.parseSuggestionValue('isLimitedEdition', 'yes')).toBe(true);
    expect(asAny.parseSuggestionValue('releaseDate', '2026-01-01')).toBeInstanceOf(Date);
    expect(asAny.parseSuggestionValue('name', ' Panini ')).toBe('Panini');
  });

  it('maps response dto and catalog image fallback helpers', async () => {
    const asAny = service as any;

    expect(asAny.toResponseDto({ id: 's1', votesApprove: 2, votesReject: 1 })).toEqual(
      expect.objectContaining({ Id: 's1', Votes: { Approve: 2, Reject: 1, Total: 3 } }),
    );
    expect(asAny.isMissingCatalogImageTablesError(new Error('CollectionImage does not exist'))).toBe(true);

    const warnSpy = jest.spyOn(asAny.logger, 'warn').mockImplementation(() => undefined);
    const debugSpy = jest.spyOn(asAny.logger, 'debug').mockImplementation(() => undefined);
    asAny.logCatalogImageFallbackOnce(new Error('CollectionImage does not exist'));
    asAny.logCatalogImageFallbackOnce(new Error('CollectionImage does not exist'));
    expect(warnSpy).toHaveBeenCalledTimes(1);
    expect(debugSpy).toHaveBeenCalledTimes(1);

    const result = await asAny.withCatalogImageRelationFallback(
      async () => {
        throw new Error('CollectionImage does not exist');
      },
      async () => 'fallback',
    );
    expect(result).toBe('fallback');

    warnSpy.mockRestore();
    debugSpy.mockRestore();
  });

  it('resolves governance config fallback and cache', async () => {
    const config = await (service as any).getGovernanceConfig();
    const cached = await (service as any).getGovernanceConfig();

    expect(config.voteThresholdPercentage).toBeGreaterThan(0);
    expect(cached).toBe(config);
  });

  it('resolves ownership audiences across collection, item and item version hierarchies', async () => {
    mockPrismaService.userCollection.findMany
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([{ UserId: 'u-sim-1' }])
      .mockResolvedValueOnce([{ UserId: 'u-collection' }])
      .mockResolvedValueOnce([{ UserId: 'u-parent-collection' }])
      .mockResolvedValueOnce([{ UserId: 'u-item-parent-collection' }]);
    mockPrismaService.collection.findUnique.mockResolvedValueOnce({
      similarityMatches: [{ collectionId: 'c-sim-1' }],
    });

    const collectionAudience = await (service as any).resolveOwnershipAudience(
      GovernanceEntityType.COLLECTION,
      'c1',
    );
    expect(Array.from(collectionAudience)).toEqual(['u-sim-1']);

    mockPrismaService.item.findUnique.mockResolvedValueOnce({
      collectionId: 'c-parent',
      similarityMatches: [],
    });
    mockPrismaService.userItem.findMany.mockResolvedValueOnce([{ UserId: 'u-item' }]);

    const itemAudience = await (service as any).resolveOwnershipAudience(GovernanceEntityType.ITEM, 'i1');
    expect(Array.from(itemAudience).sort()).toEqual(['u-collection', 'u-item'].sort());

    mockPrismaService.itemVersion.findUnique.mockResolvedValueOnce({
      itemId: 'i-parent',
      similarityMatches: [],
      item: { collectionId: 'c-parent-2' },
    });
    mockPrismaService.userItemVersion.findMany.mockResolvedValueOnce([{ UserId: 'u-version' }]);
    mockPrismaService.userItem.findMany.mockResolvedValueOnce([{ UserId: 'u-item-owner' }]);

    const versionAudience = await (service as any).resolveOwnershipAudience(
      GovernanceEntityType.ITEM_VERSION,
      'iv1',
    );
    expect(Array.from(versionAudience).sort()).toEqual(['u-item-owner', 'u-parent-collection', 'u-version'].sort());
  });

  it('resolves relevant entity ids from direct ownership and organization scope', async () => {
    mockPrismaService.userCollection.findMany.mockReset();
    mockPrismaService.userItem.findMany.mockReset();
    mockPrismaService.userItemVersion.findMany.mockReset();
    mockPrismaService.actor.findUnique.mockReset();
    mockPrismaService.item.findMany.mockReset();
    mockPrismaService.itemVersion.findMany.mockReset();
    mockPrismaService.collection.findMany.mockReset();

    mockPrismaService.userCollection.findMany.mockResolvedValueOnce([{ CollectionId: 'c1' }]);
    mockPrismaService.userItem.findMany.mockResolvedValueOnce([{ ItemId: 'i1' }]);
    mockPrismaService.userItemVersion.findMany.mockResolvedValueOnce([{ ItemVersionId: 'iv1' }]);
    mockPrismaService.actor.findUnique.mockResolvedValueOnce({ organizationId: 'org-1' });
    mockPrismaService.item.findMany
      .mockResolvedValueOnce([{ collectionId: 'c-from-item' }])
      .mockResolvedValueOnce([{ id: 'i-org', collectionId: 'c-org' }]);
    mockPrismaService.itemVersion.findMany
      .mockResolvedValueOnce([{ itemId: 'i-from-version' }])
      .mockResolvedValueOnce([{ id: 'iv-org', itemId: 'i-org' }]);
    mockPrismaService.collection.findMany.mockResolvedValueOnce([{ id: 'c-org' }]);

    const result = await (service as any).resolveRelevantEntityIdsForActor('actor-1');

    expect(result).toEqual({
      collectionIds: expect.arrayContaining(['c1', 'c-from-item', 'c-org']),
      itemIds: expect.arrayContaining(['i1', 'i-from-version', 'i-org']),
      itemVersionIds: expect.arrayContaining(['iv1', 'iv-org']),
    });
  });

  it('resolves publisher reviewer actors across supported entity types and fail-open errors', async () => {
    mockPrismaService.publisher.findUnique.mockResolvedValueOnce({ organizationId: 'org-pub' });
    mockPrismaService.actor.findFirst.mockResolvedValueOnce({ id: 'actor-publisher' });
    await expect(
      (service as any).resolvePublisherReviewerActorId(GovernanceEntityType.PUBLISHER, 'p1'),
    ).resolves.toBe('actor-publisher');

    mockPrismaService.collection.findUnique.mockResolvedValueOnce({ publisher: { organizationId: 'org-collection' } });
    mockPrismaService.actor.findFirst.mockResolvedValueOnce({ id: 'actor-collection' });
    await expect(
      (service as any).resolvePublisherReviewerActorId(GovernanceEntityType.COLLECTION, 'c1'),
    ).resolves.toBe('actor-collection');

    mockPrismaService.item.findUnique.mockResolvedValueOnce({ collection: { publisher: { organizationId: 'org-item' } } });
    mockPrismaService.actor.findFirst.mockResolvedValueOnce({ id: 'actor-item' });
    await expect(
      (service as any).resolvePublisherReviewerActorId(GovernanceEntityType.ITEM, 'i1'),
    ).resolves.toBe('actor-item');

    mockPrismaService.itemVersion.findUnique.mockResolvedValueOnce({
      item: { collection: { publisher: { organizationId: 'org-version' } } },
    });
    mockPrismaService.actor.findFirst.mockResolvedValueOnce({ id: 'actor-version' });
    await expect(
      (service as any).resolvePublisherReviewerActorId(GovernanceEntityType.ITEM_VERSION, 'iv1'),
    ).resolves.toBe('actor-version');

    const warnSpy = jest.spyOn((service as any).logger, 'warn').mockImplementation(() => undefined);
    mockPrismaService.publisher.findUnique.mockRejectedValueOnce(new Error('db down'));
    await expect(
      (service as any).resolvePublisherReviewerActorId(GovernanceEntityType.PUBLISHER, 'p2'),
    ).resolves.toBeNull();
    expect(warnSpy).toHaveBeenCalled();
    warnSpy.mockRestore();
  });

  it('applies approved suggestion changes for direct fields, catalog images and collection patch calls', async () => {
    const asAny = service as any;
    const patchSpy = jest.spyOn(asAny, 'callWikiCollectionPatch').mockResolvedValue(undefined);

    await asAny.applyApprovedSuggestionChange({
      entityType: GovernanceEntityType.COLLECTION,
      entityId: 'c1',
      fieldName: 'name',
      newValue: 'Panini',
    });
    expect(mockPrismaService.collection.update).toHaveBeenCalledWith({ where: { id: 'c1' }, data: { name: 'Panini' } });

    await asAny.applyApprovedSuggestionChange({
      entityType: GovernanceEntityType.COLLECTION,
      entityId: 'c1',
      fieldName: 'totalItems',
      newValue: '12',
      proposedBy: 'actor-1',
    });
    expect(patchSpy).toHaveBeenCalledWith('c1', '/patch/total-items', { totalItems: 12 }, 'actor-1');

    await asAny.applyApprovedSuggestionChange({
      entityType: GovernanceEntityType.ITEM,
      entityId: 'i1',
      fieldName: 'catalogImages',
      payload: { catalogImages: [{ url: 'https://img/1.png', isPrimary: true }] },
    });
    expect(mockPrismaService.itemImage.deleteMany).toHaveBeenCalled();
    expect(mockPrismaService.itemImage.createMany).toHaveBeenCalled();
    expect(mockPrismaService.item.update).toHaveBeenCalledWith(expect.objectContaining({ where: { id: 'i1' } }));
  });

  it('resolves suggestion display with fallback and executes collection patch requests', async () => {
    mockPrismaService.collection.findUnique
      .mockRejectedValueOnce(new Error('CollectionImage does not exist'))
      .mockResolvedValueOnce({ name: 'Album', imageUrl: 'legacy.png', collectionTag: { name: 'FIFA' } });

    const display = await (service as any).resolveSuggestionDisplay({
      id: 's1',
      entityType: GovernanceEntityType.COLLECTION,
      entityId: 'c1',
    });
    expect(display).toEqual(expect.objectContaining({ entityLabel: 'Colección', entityName: 'Album de FIFA' }));

    (global.fetch as jest.Mock).mockResolvedValueOnce({ ok: false, status: 500, text: jest.fn().mockResolvedValue('boom') });
    (global.fetch as jest.Mock).mockResolvedValueOnce({ ok: true, status: 200, text: jest.fn() });

    await expect((service as any).callWikiCollectionPatch('c1', '/patch/container-type', { containerType: 'ALBUM' }, 'actor-1')).resolves.toBeUndefined();
  });

  it('resolves display metadata for non-collection entities and handles notification / patch failures', async () => {
    mockPrismaService.publisher.findUnique.mockResolvedValueOnce({ name: 'Topps', legalName: 'Topps LLC' });
    await expect(
      (service as any).resolveSuggestionDisplay({ entityType: GovernanceEntityType.PUBLISHER, entityId: 'p1' }),
    ).resolves.toEqual(expect.objectContaining({ entityLabel: 'Publisher', entityName: 'Topps' }));

    mockPrismaService.collectionType.findUnique.mockResolvedValueOnce({ name: 'Album' });
    await expect(
      (service as any).resolveSuggestionDisplay({ entityType: GovernanceEntityType.COLLECTION_TYPE, entityId: 'ct1' }),
    ).resolves.toEqual(expect.objectContaining({ entityLabel: 'Tipo de colección', entityName: 'Album' }));

    mockPrismaService.collectionTag.findUnique.mockResolvedValueOnce({ name: 'FIFA' });
    await expect(
      (service as any).resolveSuggestionDisplay({ entityType: GovernanceEntityType.COLLECTION_TAG, entityId: 'tag1' }),
    ).resolves.toEqual(expect.objectContaining({ entityLabel: 'Tag', entityName: 'FIFA' }));

    mockPrismaService.item.findUnique.mockResolvedValueOnce({
      name: 'Messi',
      number: '10',
      imageUrl: 'item.png',
      collection: { name: 'World Cup' },
      catalogImages: [{ url: 'primary-item.png' }],
    });
    await expect(
      (service as any).resolveSuggestionDisplay({ entityType: GovernanceEntityType.ITEM, entityId: 'i1' }),
    ).resolves.toEqual(expect.objectContaining({ entityName: '10-Messi de World Cup', entityImageUrl: 'primary-item.png' }));

    mockPrismaService.itemVersion.findUnique.mockResolvedValueOnce({
      versionName: 'Gold',
      imageUrl: 'version.png',
      catalogImages: [],
      item: { imageUrl: 'item-fallback.png', catalogImages: [{ url: 'item-primary.png' }] },
    });
    await expect(
      (service as any).resolveSuggestionDisplay({ entityType: GovernanceEntityType.ITEM_VERSION, entityId: 'iv1' }),
    ).resolves.toEqual(expect.objectContaining({ entityLabel: 'Versión', entityName: 'Gold', entityImageUrl: 'version.png' }));

    const dispatchSpy = jest.spyOn(service as any, 'dispatchNotificationEvent').mockResolvedValue(undefined);
    jest.spyOn(service as any, 'resolveAudienceForSuggestion').mockResolvedValueOnce({
      eligibleVoterIds: new Set(['user-2', 'user-3']),
      publisherReviewerId: null,
    });
    jest.spyOn(service as any, 'resolveSuggestionDisplay').mockResolvedValueOnce({
      entityLabel: 'Colección',
      entityName: 'Album',
      entityImageUrl: null,
    });
    await (service as any).notifyEligibleVotersOfSuggestion(
      { id: 's1', proposedBy: 'user-1', fieldName: 'name', oldValue: 'old', newValue: 'new' },
      'SUGGESTION_MOVED_TO_COMMUNITY',
    );
    expect(dispatchSpy).toHaveBeenCalledWith(expect.objectContaining({ recipientIds: ['user-2', 'user-3'] }));

    (global.fetch as jest.Mock).mockResolvedValue({ ok: false, status: 500, text: jest.fn().mockResolvedValue('boom') });
    await expect(
      (service as any).callWikiCollectionPatch('c1', '/patch/numbering-type', { numberingType: 'SERIAL' }, 'actor-1'),
    ).rejects.toThrow(BadRequestException);
  });

  it('builds lifecycle labels and skips relation queries when fallback mode is already known', async () => {
    const asAny = service as any;

    expect(asAny.buildLifecycleEntityReference({ entityType: GovernanceEntityType.ITEM, entityName: 'Messi' })).toBe(
      'el item "Messi"',
    );
    expect(
      asAny.buildLifecycleEntityReference({ entityType: GovernanceEntityType.ITEM_VERSION, entityName: 'Gold' }),
    ).toBe('la version "Gold"');
    expect(
      asAny.buildLifecycleSubjectWithField({
        entityType: GovernanceEntityType.COLLECTION,
        entityName: 'Album',
        fieldName: 'name',
        oldValue: 'none',
        newValue: 'Panini',
      }),
    ).toContain('la creacion');
    expect(
      asAny.buildLifecycleSubjectWithField({
        entityType: GovernanceEntityType.ITEM,
        entityName: 'Messi',
        fieldName: 'number',
        oldValue: '9',
        newValue: '10',
      }),
    ).toContain('el cambio');

    asAny.catalogImageRelationsAvailable = false;
    const withRelations = jest.fn().mockResolvedValue('relations');
    const withoutRelations = jest.fn().mockResolvedValue('fallback');

    await expect(asAny.withCatalogImageRelationFallback(withRelations, withoutRelations)).resolves.toBe('fallback');
    expect(withRelations).not.toHaveBeenCalled();
    expect(withoutRelations).toHaveBeenCalled();
  });

  it('dispatches background notification batches and reports failures', async () => {
    const asAny = service as any;
    const warnSpy = jest.spyOn(asAny.logger, 'warn').mockImplementation(() => undefined);
    const dispatchSpy = jest
      .spyOn(asAny, 'dispatchNotificationEvent')
      .mockRejectedValueOnce(new Error('boom'))
      .mockResolvedValueOnce(undefined);

    asAny.dispatchNotificationEventsInBackground([
      { recipientIds: ['u1'], type: 'A', title: 'one', suggestionId: 's1' },
      { recipientIds: ['u2'], type: 'B', title: 'two', suggestionId: 's2' },
    ]);

    await new Promise((resolve) => setImmediate(resolve));

    expect(dispatchSpy).toHaveBeenCalledTimes(2);
    expect(warnSpy).toHaveBeenCalledWith(expect.stringContaining('1/2 notification dispatch task(s) failed'));

    warnSpy.mockRestore();
  });

  it('groups lifecycle digest notifications by recipient and handles builder failures', async () => {
    const asAny = service as any;
    const dispatchBatchSpy = jest.spyOn(asAny, 'dispatchNotificationEventsInBackground').mockImplementation(() => undefined);
    jest.spyOn(asAny, 'resolveSuggestionDisplay').mockResolvedValue({
      entityLabel: 'Colección',
      entityName: 'Album Mundial',
      entityImageUrl: null,
    });

    asAny.dispatchLifecycleDigestNotificationInBackground(
      [
        { id: 's1', proposedBy: 'u1', entityId: 'c1', entityType: GovernanceEntityType.COLLECTION, fieldName: 'name' },
        { id: 's2', proposedBy: 'u1', entityId: 'c2', entityType: GovernanceEntityType.COLLECTION, fieldName: 'year' },
        { id: 's3', proposedBy: 'u2', entityId: 'i1', entityType: GovernanceEntityType.ITEM, fieldName: 'number', entityName: 'Messi' },
      ],
      'SUGGESTION_ESCALATED_SYSTEM',
      (count: number) => `title-${count}`,
      (count: number, sample: { entityName?: string }) => `body-${count}-${sample.entityName}`,
      'SUGGESTION_ESCALATED_SYSTEM',
    );

    await new Promise((resolve) => setImmediate(resolve));

    expect(dispatchBatchSpy).toHaveBeenCalledWith([
      expect.objectContaining({ recipientIds: ['u1'], title: 'title-2', suggestionId: 's1' }),
      expect.objectContaining({ recipientIds: ['u2'], title: 'title-1', suggestionId: 's3' }),
    ]);

    const warnSpy = jest.spyOn(asAny.logger, 'warn').mockImplementation(() => undefined);
    jest.spyOn(asAny, 'resolveSuggestionDisplay').mockRejectedValueOnce(new Error('display down'));

    asAny.dispatchLifecycleDigestNotificationInBackground(
      [{ id: 's4', proposedBy: 'u3', entityId: 'c9', entityType: GovernanceEntityType.COLLECTION, fieldName: 'name' }],
      'SUGGESTION_ESCALATED_SYSTEM',
      () => {
        throw new Error('title failure');
      },
      () => 'body',
      'SUGGESTION_ESCALATED_SYSTEM',
    );

    await new Promise((resolve) => setImmediate(resolve));
    await new Promise((resolve) => setImmediate(resolve));

    expect(warnSpy).toHaveBeenCalledWith(expect.stringContaining('failed to build lifecycle digest notifications'));
    warnSpy.mockRestore();
  });

  it('handles notification creation errors and ignored suggestion materialization fields', async () => {
    const asAny = service as any;
    const warnSpy = jest.spyOn(asAny.logger, 'warn').mockImplementation(() => undefined);

    jest.spyOn(asAny, 'resolveSuggestionDisplay').mockRejectedValueOnce(new Error('display failed'));
    await expect(
      asAny.notifyEligibleVotersOfSuggestion(
        { id: 's1', proposedBy: 'user-1', entityType: GovernanceEntityType.COLLECTION, entityId: 'c1', fieldName: 'name' },
        'SUGGESTION_MOVED_TO_COMMUNITY',
      ),
    ).resolves.toBeUndefined();
    expect(warnSpy).toHaveBeenCalledWith('Error creating governance notifications:', expect.any(Error));

    await expect(
      asAny.applyApprovedSuggestionChange({
        entityType: GovernanceEntityType.COLLECTION,
        entityId: 'c1',
        fieldName: 'unknownField',
        newValue: 'ignored',
      }),
    ).resolves.toBeUndefined();
    expect(mockPrismaService.collection.update).not.toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ unknownField: 'ignored' }) }),
    );

    warnSpy.mockRestore();
  });

  it('handles empty recipient notifications and default publisher reviewer fallbacks', async () => {
    const asAny = service as any;
    const debugSpy = jest.spyOn(asAny.logger, 'debug').mockImplementation(() => undefined);

    jest.spyOn(asAny, 'resolveSuggestionDisplay').mockResolvedValueOnce({
      entityLabel: 'Colección',
      entityName: 'Album',
      entityImageUrl: null,
    });
    jest.spyOn(asAny, 'resolveAudienceForSuggestion').mockResolvedValueOnce({
      eligibleVoterIds: new Set(),
      publisherReviewerId: null,
    });
    const dispatchSpy = jest.spyOn(asAny, 'dispatchNotificationEvent').mockResolvedValue(undefined);

    await expect(
      asAny.notifyEligibleVotersOfSuggestion(
        { id: 's-empty', proposedBy: 'user-1', fieldName: 'name', oldValue: 'a', newValue: 'b' },
        'SUGGESTION_MOVED_TO_COMMUNITY',
      ),
    ).resolves.toBeUndefined();

    expect(dispatchSpy).not.toHaveBeenCalled();
    expect(debugSpy).toHaveBeenCalledWith(expect.stringContaining('No eligible voters found for suggestion s-empty'));

    await expect(
      asAny.resolvePublisherReviewerActorId('UNSUPPORTED_ENTITY', 'entity-1'),
    ).resolves.toBeNull();

    debugSpy.mockRestore();
  });

  it('covers background notification no-op and success-without-warning paths', async () => {
    const asAny = service as any;
    const warnSpy = jest.spyOn(asAny.logger, 'warn').mockImplementation(() => undefined);

    asAny.dispatchNotificationEventsInBackground([]);

    const dispatchSpy = jest.spyOn(asAny, 'dispatchNotificationEvent').mockResolvedValue(undefined);
    asAny.dispatchNotificationEventsInBackground([
      { recipientIds: ['u1'], type: 'A', title: 'ok-1', suggestionId: 's1' },
      { recipientIds: ['u2'], type: 'B', title: 'ok-2', suggestionId: 's2' },
    ]);

    await new Promise((resolve) => setImmediate(resolve));

    expect(dispatchSpy).toHaveBeenCalledTimes(2);
    expect(warnSpy).not.toHaveBeenCalled();

    warnSpy.mockRestore();
  });

  it('covers remaining approved-change branches for entity-specific updates and guarded exits', async () => {
    const asAny = service as any;
    const patchSpy = jest.spyOn(asAny, 'callWikiCollectionPatch').mockResolvedValue(undefined);

    await asAny.applyApprovedSuggestionChange({
      entityType: GovernanceEntityType.COLLECTION,
      entityId: 'c1',
      fieldName: 'containerType',
      newValue: 'ALBUM',
      proposedBy: 'actor-1',
    });
    expect(patchSpy).toHaveBeenCalledWith('c1', '/patch/container-type', { containerType: 'ALBUM' }, 'actor-1');

    const patchCallsBeforeInvalidTotal = patchSpy.mock.calls.length;
    await asAny.applyApprovedSuggestionChange({
      entityType: GovernanceEntityType.COLLECTION,
      entityId: 'c1',
      fieldName: 'totalItems',
      newValue: 'not-a-number',
      proposedBy: 'actor-1',
    });
    expect(patchSpy.mock.calls.length).toBe(patchCallsBeforeInvalidTotal);

    await asAny.applyApprovedSuggestionChange({
      entityType: GovernanceEntityType.COLLECTION,
      entityId: 'c1',
      fieldName: 'numberingType',
      newValue: 'SERIAL',
      proposedBy: 'actor-1',
    });
    expect(patchSpy).toHaveBeenCalledWith('c1', '/patch/numbering-type', { numberingType: 'SERIAL' }, 'actor-1');

    await asAny.applyApprovedSuggestionChange({
      entityType: GovernanceEntityType.ITEM_VERSION,
      entityId: 'iv1',
      fieldName: 'versionName',
      newValue: 'Gold Prism',
    });
    expect(mockPrismaService.itemVersion.update).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 'iv1' }, data: { versionName: 'Gold Prism' } }),
    );

    await asAny.applyApprovedSuggestionChange({
      entityType: GovernanceEntityType.PUBLISHER,
      entityId: 'p1',
      fieldName: 'name',
      newValue: 'Topps',
    });
    expect(mockPrismaService.publisher.update).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 'p1' }, data: { name: 'Topps' } }),
    );

    await asAny.applyApprovedSuggestionChange({
      entityType: GovernanceEntityType.COLLECTION_TYPE,
      entityId: 'ct1',
      fieldName: 'slug',
      newValue: 'album',
    });
    expect(mockPrismaService.collectionType.update).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 'ct1' }, data: { slug: 'album' } }),
    );

    await asAny.applyApprovedSuggestionChange({
      entityType: GovernanceEntityType.COLLECTION_TAG,
      entityId: 'tag1',
      fieldName: 'popularityScore',
      newValue: '7',
    });
    expect(mockPrismaService.collectionTag.update).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 'tag1' }, data: { popularityScore: '7' } }),
    );

    const tagCalls = mockPrismaService.collectionTag.update.mock.calls.length;
    await asAny.applyApprovedSuggestionChange({
      entityType: GovernanceEntityType.COLLECTION_TAG,
      entityId: 'tag1',
      fieldName: '',
      newValue: 'ignored',
    });
    expect(mockPrismaService.collectionTag.update.mock.calls.length).toBe(tagCalls);
  });

  it('covers callWikiCollectionPatch fetch-exception fallback path', async () => {
    (global.fetch as jest.Mock).mockRejectedValue(new Error('socket hang up'));

    await expect(
      (service as any).callWikiCollectionPatch('c1', '/patch/numbering-type', { numberingType: 'SERIAL' }, 'actor-1'),
    ).rejects.toThrow(BadRequestException);
  });
});

describe('reconcileSuggestionLifecycle', () => {
  let service: GovernanceSuggestionService;

  const mockPrismaService = {
    $transaction: jest.fn(),
    suggestion: {
      create: jest.fn(),
      findUnique: jest.fn(),
      findMany: jest.fn(),
      update: jest.fn(),
      updateMany: jest.fn(),
      count: jest.fn(),
    },
    suggestionVote: {
      create: jest.fn(),
      findUnique: jest.fn(),
      findMany: jest.fn(),
      upsert: jest.fn(),
    },
    notification: {
      create: jest.fn(),
    },
    governanceAuditLog: {
      create: jest.fn(),
      createMany: jest.fn(),
      findMany: jest.fn(),
    },
    auditLog: {
      create: jest.fn(),
      createMany: jest.fn(),
    },
  };

  const mockPushSenderService = {
    sendToActors: jest.fn(),
  };

  beforeEach(async () => {
    jest.resetAllMocks();
    // Simulate Prisma $transaction: resolve all operations passed as array
    mockPrismaService.$transaction.mockImplementation(
      async (ops: any[]) => Promise.all(ops.map((op) => Promise.resolve(op))),
    );
    mockPrismaService.suggestion.updateMany.mockResolvedValue({ count: 0 });
    mockPrismaService.suggestion.update.mockResolvedValue({});
    mockPrismaService.governanceAuditLog.createMany.mockResolvedValue({ count: 0 });
    mockPrismaService.auditLog.createMany.mockResolvedValue({ count: 0 });

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        GovernanceSuggestionService,
        { provide: PrismaService, useValue: mockPrismaService },
        { provide: PushSenderService, useValue: mockPushSenderService },
      ],
    }).compile();

    service = module.get<GovernanceSuggestionService>(GovernanceSuggestionService);
  });

  const now = new Date();
  const twoHoursAgo = new Date(now.getTime() - 2 * 60 * 60 * 1000);
  const sixMinutesAgo = new Date(now.getTime() - 6 * 60 * 1000);
  const threeMinutesAgo = new Date(now.getTime() - 3 * 60 * 1000);
  const elevenMinutesAgo = new Date(now.getTime() - 11 * 60 * 1000);
  const sixteenMinutesAgo = new Date(now.getTime() - 16 * 60 * 1000);
  const fourMinutesAgo = new Date(now.getTime() - 4 * 60 * 1000);

  // When suggestion.findMany returns [], getLatestAuditTimestampByAction returns early
  // without calling governanceAuditLog.findMany — so we only queue the suggestion mock.
  function setupEmptyPhase() {
    mockPrismaService.suggestion.findMany.mockResolvedValueOnce([]);
  }

  it('should escalate expired PENDING_COMMUNITY suggestion to PENDING_SYSTEM using audit timestamp', async () => {
    jest.spyOn(service as any, 'dispatchNotificationEvent').mockResolvedValue(undefined);

    mockPrismaService.suggestion.findMany.mockResolvedValueOnce([
      { id: 'sug-1', status: GovernanceSuggestionStatus.PENDING_COMMUNITY, createdAt: twoHoursAgo, proposedBy: 'user-1', entityType: 'COLLECTION', fieldName: 'name' },
    ]);
    mockPrismaService.governanceAuditLog.findMany.mockResolvedValueOnce([
      { suggestionId: 'sug-1', timestamp: sixMinutesAgo },
    ]);
    mockPrismaService.suggestion.update.mockResolvedValue({});
    mockPrismaService.governanceAuditLog.create.mockResolvedValue({});
    mockPrismaService.auditLog.create.mockResolvedValue({});
    setupEmptyPhase();
    setupEmptyPhase();

    const result = await service.reconcileSuggestionLifecycle();

    expect(result.communityToSystem).toBe(1);
    expect(result.systemToExpert).toBe(0);
    expect(result.expertClosedRejected).toBe(0);
    expect(mockPrismaService.suggestion.updateMany).toHaveBeenCalledWith({
      where: { id: { in: ['sug-1'] } },
      data: { status: GovernanceSuggestionStatus.PENDING_SYSTEM },
    });
  });

  it('should NOT escalate PENDING_COMMUNITY suggestion with stage entry within SLA window', async () => {
    jest.spyOn(service as any, 'dispatchNotificationEvent').mockResolvedValue(undefined);

    mockPrismaService.suggestion.findMany.mockResolvedValueOnce([
      { id: 'sug-2', status: GovernanceSuggestionStatus.PENDING_COMMUNITY, createdAt: twoHoursAgo, proposedBy: 'user-1', entityType: 'COLLECTION', fieldName: 'name' },
    ]);
    // 3 minutes ago → within 5-min default expiry → not expired
    mockPrismaService.governanceAuditLog.findMany.mockResolvedValueOnce([
      { suggestionId: 'sug-2', timestamp: threeMinutesAgo },
    ]);
    setupEmptyPhase();
    setupEmptyPhase();

    const result = await service.reconcileSuggestionLifecycle();

    expect(result.communityToSystem).toBe(0);
    expect(mockPrismaService.suggestion.update).not.toHaveBeenCalled();
  });

  it('should fall back to createdAt when no audit log entry exists for stage', async () => {
    jest.spyOn(service as any, 'dispatchNotificationEvent').mockResolvedValue(undefined);

    // createdAt = 2 hours ago → 2h > 5min default → expired via createdAt fallback
    mockPrismaService.suggestion.findMany.mockResolvedValueOnce([
      { id: 'sug-3', status: GovernanceSuggestionStatus.PENDING_COMMUNITY, createdAt: twoHoursAgo, proposedBy: 'user-1', entityType: 'COLLECTION', fieldName: 'name' },
    ]);
    // Empty audit log → no entry → falls back to createdAt
    mockPrismaService.governanceAuditLog.findMany.mockResolvedValueOnce([]);
    mockPrismaService.suggestion.update.mockResolvedValue({});
    mockPrismaService.governanceAuditLog.create.mockResolvedValue({});
    mockPrismaService.auditLog.create.mockResolvedValue({});
    setupEmptyPhase();
    setupEmptyPhase();

    const result = await service.reconcileSuggestionLifecycle();

    expect(result.communityToSystem).toBe(1);
  });

  it('should escalate expired PENDING_SYSTEM suggestion to PENDING_EXPERT using audit timestamp', async () => {
    jest.spyOn(service as any, 'dispatchNotificationEvent').mockResolvedValue(undefined);

    setupEmptyPhase();
    mockPrismaService.suggestion.findMany.mockResolvedValueOnce([
      { id: 'sug-sys-1', status: GovernanceSuggestionStatus.PENDING_SYSTEM, createdAt: twoHoursAgo, proposedBy: 'user-1', entityType: 'ITEM', fieldName: 'description' },
    ]);
    // 11 minutes ago → > 10-min default → expired
    mockPrismaService.governanceAuditLog.findMany.mockResolvedValueOnce([
      { suggestionId: 'sug-sys-1', timestamp: elevenMinutesAgo },
    ]);
    mockPrismaService.suggestion.update.mockResolvedValue({});
    mockPrismaService.governanceAuditLog.create.mockResolvedValue({});
    mockPrismaService.auditLog.create.mockResolvedValue({});
    setupEmptyPhase();

    const result = await service.reconcileSuggestionLifecycle();

    expect(result.systemToExpert).toBe(1);
    expect(mockPrismaService.suggestion.updateMany).toHaveBeenCalledWith({
      where: { id: { in: ['sug-sys-1'] } },
      data: { status: GovernanceSuggestionStatus.PENDING_EXPERT },
    });
  });

  it('should close expired PENDING_EXPERT suggestion as REJECTED', async () => {
    jest.spyOn(service as any, 'dispatchNotificationEvent').mockResolvedValue(undefined);
    jest.spyOn(service as any, 'resolveSuggestionDisplay').mockResolvedValue({ entityLabel: 'Item', entityName: 'Test Item' });

    setupEmptyPhase();
    setupEmptyPhase();
    mockPrismaService.suggestion.findMany.mockResolvedValueOnce([
      {
        id: 'sug-exp-1', status: GovernanceSuggestionStatus.PENDING_EXPERT, createdAt: twoHoursAgo,
        proposedBy: 'user-1', entityType: 'ITEM', tableName: 'Item', fieldName: 'name',
        entityId: 'item-1', oldValue: 'Old', newValue: 'New', votesApprove: 0, votesReject: 0,
      },
    ]);
    // 16 minutes ago → > 15-min default → expired
    mockPrismaService.governanceAuditLog.findMany.mockResolvedValueOnce([
      { suggestionId: 'sug-exp-1', timestamp: sixteenMinutesAgo },
    ]);
    mockPrismaService.suggestion.update.mockResolvedValue({});
    mockPrismaService.governanceAuditLog.create.mockResolvedValue({});
    mockPrismaService.auditLog.create.mockResolvedValue({});

    const result = await service.reconcileSuggestionLifecycle();

    expect(result.expertClosedRejected).toBe(1);
    expect(mockPrismaService.suggestion.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'sug-exp-1' },
        data: expect.objectContaining({ status: GovernanceSuggestionStatus.REJECTED }),
      }),
    );
  });

  it('should use communityExpiryMinutes override: escalate when audit entry is 4min ago and override is 3min', async () => {
    jest.spyOn(service as any, 'dispatchNotificationEvent').mockResolvedValue(undefined);

    mockPrismaService.suggestion.findMany.mockResolvedValueOnce([
      { id: 'sug-ov', status: GovernanceSuggestionStatus.PENDING_COMMUNITY, createdAt: twoHoursAgo, proposedBy: 'user-1', entityType: 'COLLECTION', fieldName: 'name' },
    ]);
    // 4 minutes ago → within default 5min, but 3-min override → expired
    mockPrismaService.governanceAuditLog.findMany.mockResolvedValueOnce([
      { suggestionId: 'sug-ov', timestamp: fourMinutesAgo },
    ]);
    mockPrismaService.suggestion.update.mockResolvedValue({});
    mockPrismaService.governanceAuditLog.create.mockResolvedValue({});
    mockPrismaService.auditLog.create.mockResolvedValue({});
    setupEmptyPhase();
    setupEmptyPhase();

    const result = await service.reconcileSuggestionLifecycle({ communityExpiryMinutes: 3 });

    expect(result.communityToSystem).toBe(1);
  });

  it('should return zero counts when no suggestions are candidates', async () => {
    setupEmptyPhase();
    setupEmptyPhase();
    setupEmptyPhase();

    const result = await service.reconcileSuggestionLifecycle();

    expect(result).toEqual({ communityToSystem: 0, systemToExpert: 0, expertClosedRejected: 0 });
    expect(mockPrismaService.suggestion.update).not.toHaveBeenCalled();
  });
});
