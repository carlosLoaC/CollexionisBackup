import {
    GovernanceEntityType,
    GovernanceSuggestionStatus,
    GovernanceVoteType,
} from '@collexionis/lib/enums';
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { BadRequestException, UnauthorizedException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { GovernanceSuggestionController } from './governance.controller';
import { GovernanceSuggestionService } from './governance.service';

const ACTOR_1 = '8af09c18-e641-4f20-ab08-26f3385ffbc8';
const ACTOR_2 = 'e4d4cf3f-b0cb-4cf6-8685-1b23ba8f9962';

function makeBearerJwt(payload: Record<string, unknown> = {}): string {
  const header = Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url');
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  return `Bearer ${header}.${body}.signature`;
}

describe('GovernanceSuggestionController', () => {
  let controller: GovernanceSuggestionController;

  const mockGovernanceService: any = {
    createSuggestion: jest.fn(),
    getSuggestions: jest.fn(),
    getVotingFeedForActor: jest.fn(),
    getAuditFeedForActor: jest.fn(),
    getSystemReviewQueue: jest.fn(),
    getExpertReviewQueue: jest.fn(),
    getSuggestionDetail: jest.fn(),
    getSuggestionAuditTrail: jest.fn(),
    voteOnSuggestion: jest.fn(),
    systemDecide: jest.fn(),
    expertDecide: jest.fn(),
    escalateExpiredToSystem: jest.fn(),
    reconcileSuggestionLifecycle: jest.fn(),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [GovernanceSuggestionController],
      providers: [
        {
          provide: GovernanceSuggestionService,
          useValue: mockGovernanceService,
        },
      ],
    }).compile();

    controller = module.get<GovernanceSuggestionController>(GovernanceSuggestionController);
    jest.clearAllMocks();
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('createSuggestion', () => {
    const mockSuggestionDto = {
      entityType: GovernanceEntityType.COLLECTION,
      tableName: 'Collection',
      fieldName: 'name',
      entityId: 'entity-1',
      oldValue: 'Old',
      newValue: 'New',
    };

    it('creates a suggestion with actor id from header', async () => {
      const mockResponse = {
        id: 'suggestion-1',
        ...mockSuggestionDto,
        proposedBy: 'user-1',
        status: GovernanceSuggestionStatus.OPEN,
        votes: { approve: 0, reject: 0, total: 0 },
        createdAt: new Date(),
      };

      mockGovernanceService.createSuggestion.mockResolvedValueOnce(mockResponse);

      const result = await controller.createSuggestion(
        mockSuggestionDto as any,
        ACTOR_1,
        makeBearerJwt({ activeActorId: ACTOR_1 }),
      );

      expect(result).toEqual(mockResponse);
      expect(mockGovernanceService.createSuggestion).toHaveBeenCalledWith(mockSuggestionDto, ACTOR_1);
    });

    it('throws BadRequestException if X-Actor-Id header is missing', async () => {
      await expect(controller.createSuggestion(mockSuggestionDto as any, '', makeBearerJwt())).rejects.toThrow(
        UnauthorizedException,
      );
      await expect(controller.createSuggestion(mockSuggestionDto as any, ACTOR_1, '')).rejects.toThrow(
        UnauthorizedException,
      );
    });
  });

  describe('getSuggestions', () => {
    it('returns list of suggestions', async () => {
      const mockSuggestions = [
        { id: '1', entityType: GovernanceEntityType.COLLECTION, status: GovernanceSuggestionStatus.OPEN },
      ];

      mockGovernanceService.getSuggestions.mockResolvedValueOnce(mockSuggestions);

      const result = await controller.getSuggestions();

      expect(result).toEqual(mockSuggestions);
      expect(mockGovernanceService.getSuggestions).toHaveBeenCalledWith({
        status: undefined,
        entityType: undefined,
        entityId: undefined,
      });
    });

    it('passes status filter to service', async () => {
      mockGovernanceService.getSuggestions.mockResolvedValueOnce([]);

      await controller.getSuggestions(GovernanceSuggestionStatus.OPEN);

      expect(mockGovernanceService.getSuggestions).toHaveBeenCalledWith({
        status: GovernanceSuggestionStatus.OPEN,
        entityType: undefined,
        entityId: undefined,
      });
    });
  });

  describe('getSuggestionDetail', () => {
    it('returns suggestion with votes', async () => {
      const mockDetail = {
        id: 'suggestion-1',
        entityType: 'COLLECTION',
        votes: { approve: 1, reject: 0, total: 1 },
      };

      mockGovernanceService.getSuggestionDetail.mockResolvedValueOnce(mockDetail);

      const result = await controller.getSuggestionDetail('suggestion-1');

      expect(result).toEqual(mockDetail);
      expect(mockGovernanceService.getSuggestionDetail).toHaveBeenCalledWith('suggestion-1', {
        votesLimit: undefined,
      });
    });
  });

  describe('additional read endpoints', () => {
    it('returns voting feed and requires actor header', async () => {
      mockGovernanceService.getVotingFeedForActor.mockResolvedValueOnce([{ id: 's1' }]);

      await expect(controller.getMyVotingFeed(ACTOR_1, makeBearerJwt({ activeActorId: ACTOR_1 }), 'all', '25')).resolves.toEqual([{ id: 's1' }]);
      expect(mockGovernanceService.getVotingFeedForActor).toHaveBeenCalledWith(ACTOR_1, {
        actionableOnly: false,
        limit: 25,
      });

      await expect(controller.getMyVotingFeed('', makeBearerJwt(), 'actionable')).rejects.toThrow(UnauthorizedException);
      await expect(controller.getMyVotingFeed(ACTOR_1, '', 'actionable')).rejects.toThrow(UnauthorizedException);
    });

    it('returns audit feed using actor header and rejects missing actor ids', async () => {
      mockGovernanceService.getAuditFeedForActor.mockResolvedValueOnce({ Items: [], Page: 1, Limit: 20, HasMore: false });

      await expect(controller.getMyAuditFeed(ACTOR_2, makeBearerJwt({ activeActorId: ACTOR_2 }), '2', '10', 'false')).resolves.toEqual(
        expect.objectContaining({ hasMore: false }),
      );
      expect(mockGovernanceService.getAuditFeedForActor).toHaveBeenCalledWith(ACTOR_2, {
        page: 2,
        limit: 10,
        approvedOnly: false,
      });

      await expect(controller.getMyAuditFeed('', makeBearerJwt(), undefined, undefined, undefined)).rejects.toThrow(
        UnauthorizedException,
      );
      await expect(controller.getMyAuditFeed(ACTOR_2, '', undefined, undefined, undefined)).rejects.toThrow(
        UnauthorizedException,
      );
    });

    it('returns system queue, expert queue and suggestion audit', async () => {
      mockGovernanceService.getSystemReviewQueue.mockResolvedValueOnce([{ id: 'sys-1' }]);
      mockGovernanceService.getExpertReviewQueue.mockResolvedValueOnce([{ id: 'exp-1' }]);
      mockGovernanceService.getSuggestionAuditTrail.mockResolvedValueOnce({ Items: [{ Id: 'a1' }], Page: 1, Limit: 50, HasMore: false });

      await expect(controller.getSystemQueue('2', '5')).resolves.toEqual([{ id: 'sys-1' }]);
      expect(mockGovernanceService.getSystemReviewQueue).toHaveBeenCalledWith({ page: 2, limit: 5 });

      await expect(controller.getExpertQueue('3', '7')).resolves.toEqual([{ id: 'exp-1' }]);
      expect(mockGovernanceService.getExpertReviewQueue).toHaveBeenCalledWith({ page: 3, limit: 7 });

      await expect(controller.getSuggestionAudit('s1', '4', '9')).resolves.toEqual(
        expect.objectContaining({ items: [{ id: 'a1' }] }),
      );
      expect(mockGovernanceService.getSuggestionAuditTrail).toHaveBeenCalledWith('s1', { page: 4, limit: 9 });
    });
  });

  describe('voteOnSuggestion', () => {
    const mockVoteDto = {
      voteType: GovernanceVoteType.APPROVE,
      reasoning: 'Good idea',
    };

    it('records a vote', async () => {
      const mockVoteResponse = {
        success: true,
        vote: { id: 'vote-1', suggestionId: 'suggestion-1', voterId: 'user-2', voteType: GovernanceVoteType.APPROVE },
      };

      mockGovernanceService.voteOnSuggestion.mockResolvedValueOnce(mockVoteResponse);

      const result = await controller.voteOnSuggestion(
        'suggestion-1',
        mockVoteDto as any,
        ACTOR_2,
        makeBearerJwt({ activeActorId: ACTOR_2 }),
      );

      expect(result).toEqual(mockVoteResponse);
      expect(mockGovernanceService.voteOnSuggestion).toHaveBeenCalledWith('suggestion-1', ACTOR_2, mockVoteDto);
    });

    it('throws BadRequestException if X-Actor-Id header is missing', async () => {
      await expect(
        controller.voteOnSuggestion('suggestion-1', mockVoteDto as any, '', makeBearerJwt()),
      ).rejects.toThrow(UnauthorizedException);
      await expect(
        controller.voteOnSuggestion('suggestion-1', mockVoteDto as any, ACTOR_2, ''),
      ).rejects.toThrow(UnauthorizedException);
    });
  });

  describe('reconcileLifecycle', () => {
    const originalKey = process.env.INTERNAL_SERVICE_KEY;
    const originalNodeEnv = process.env.NODE_ENV;

    beforeEach(() => {
      process.env.INTERNAL_SERVICE_KEY = 'svc-key';
      delete process.env.NODE_ENV;
    });

    afterEach(() => {
      process.env.INTERNAL_SERVICE_KEY = originalKey;
      process.env.NODE_ENV = originalNodeEnv;
    });

    it('forwards lifecycle options to service', async () => {
      mockGovernanceService.reconcileSuggestionLifecycle.mockResolvedValueOnce({
        communityToSystem: 1,
        systemToExpert: 2,
        expertClosedRejected: 3,
      });

      const result = await controller.reconcileLifecycle(
        {
          communityExpiryMinutes: 5,
          systemReviewExpiryMinutes: 10,
          expertReviewExpiryMinutes: 15,
          expiryDays: 1,
        },
        'svc-key',
      );

      expect(result).toEqual({
        communityToSystem: 1,
        systemToExpert: 2,
        expertClosedRejected: 3,
      });
      expect(mockGovernanceService.reconcileSuggestionLifecycle).toHaveBeenCalledWith({
        communityExpiryMinutes: 5,
        systemReviewExpiryMinutes: 10,
        expertReviewExpiryMinutes: 15,
        legacyCommunityExpiryDays: 1,
      });
    });

    it('rejects invalid service key', async () => {
      await expect(
        controller.reconcileLifecycle({}, 'wrong-key'),
      ).rejects.toThrow(BadRequestException);
    });

    it('SECURITY: rejects lifecycle endpoints in production when service key is not configured', async () => {
      process.env.NODE_ENV = 'production';
      delete process.env.INTERNAL_SERVICE_KEY;

      await expect(controller.reconcileLifecycle({}, 'anything')).rejects.toThrow(BadRequestException);
      await expect(controller.escalateExpired({}, 'anything')).rejects.toThrow(BadRequestException);
    });

    it('handles system, expert and deprecated escalation endpoints', async () => {
      mockGovernanceService.systemDecide.mockResolvedValueOnce(undefined);
      mockGovernanceService.expertDecide.mockResolvedValueOnce(undefined);
      mockGovernanceService.escalateExpiredToSystem.mockResolvedValueOnce(3);

      await expect(controller.systemDecide('s1', { decision: 'APPROVE' }, ACTOR_1, makeBearerJwt({ activeActorId: ACTOR_1 }))).resolves.toEqual({ success: true });
      expect(mockGovernanceService.systemDecide).toHaveBeenCalledWith('s1', ACTOR_1, 'APPROVE', undefined);

      await expect(controller.expertDecide('s1', { decision: 'REJECT', reasoning: 'bad' }, ACTOR_1, makeBearerJwt({ activeActorId: ACTOR_1 }))).resolves.toEqual({ success: true });
      expect(mockGovernanceService.expertDecide).toHaveBeenCalledWith('s1', ACTOR_1, 'REJECT', 'bad');

      await expect(controller.escalateExpired({ expiryMinutes: 15 }, 'svc-key')).resolves.toEqual({ escalated: 3 });
      expect(mockGovernanceService.escalateExpiredToSystem).toHaveBeenCalledWith(15, undefined);
    });

    it('validates required actor ids and decisions for moderation endpoints', async () => {
      await expect(controller.systemDecide('s1', {} as any, '', makeBearerJwt())).rejects.toThrow(UnauthorizedException);
      await expect(controller.systemDecide('s1', {} as any, ACTOR_1, '')).rejects.toThrow(UnauthorizedException);
      await expect(controller.systemDecide('s1', {} as any, ACTOR_1, makeBearerJwt({ activeActorId: ACTOR_1 }))).rejects.toThrow(BadRequestException);
      await expect(controller.expertDecide('s1', { decision: 'ESCALATE_EXPERT' as any }, ACTOR_1, makeBearerJwt({ activeActorId: ACTOR_1 }))).rejects.toThrow(
        BadRequestException,
      );
    });
  });
});

