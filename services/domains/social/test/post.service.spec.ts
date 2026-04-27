/* eslint-disable @typescript-eslint/no-explicit-any */
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { PostService } from '../src/post/post.service';

describe('PostService - Like Counter Idempotency', () => {
  let service: PostService;
  let prismaServiceMock: Record<string, any>;
  let rateLimiterMock: Record<string, any>;

  beforeEach(() => {
    prismaServiceMock = {
      post: {
        findUnique: jest.fn(),
        update: jest.fn(),
        delete: jest.fn(),
        findMany: jest.fn(),
        count: jest.fn(),
      },
      postLike: {
        findUnique: jest.fn(),
        createMany: jest.fn(),
        delete: jest.fn(),
      },
      postComment: {
        findMany: jest.fn(),
        create: jest.fn(),
        delete: jest.fn(),
        findUnique: jest.fn(),
      },
      $transaction: jest.fn((arg: unknown) => {
        if (typeof arg === 'function') {
          return (arg as any)(prismaServiceMock);
        }
        return Promise.resolve(arg);
      }),
    };

    rateLimiterMock = {
      checkLike: jest.fn(),
      checkComment: jest.fn(),
    };

    service = new PostService(prismaServiceMock as any, rateLimiterMock as any);
  });

  describe('likePost', () => {
    it('should increment counter only once when like is NEW', async () => {
      const postId = 'post-1';
      const actorId = 'actor-1';

      prismaServiceMock.post.findUnique.mockResolvedValue({ id: postId, likesCount: 5 });
      prismaServiceMock.postLike.createMany.mockResolvedValue({ count: 1 }); // 1 new like
      prismaServiceMock.post.update.mockResolvedValue({ likesCount: 6 });

      await service.likePost(postId, actorId);

      // Transaction called with callback
      expect(rateLimiterMock.checkLike).toHaveBeenCalledWith(actorId);
      expect(prismaServiceMock.postLike.createMany).toHaveBeenCalledWith({
        data: [{ postId, actorId }],
        skipDuplicates: true,
      });
      expect(prismaServiceMock.post.update).toHaveBeenCalledWith({
        where: { id: postId },
        data: { likesCount: { increment: 1 } },
      });
    });

    it('should NOT increment counter when like already exists (IDEMPOTENT)', async () => {
      const postId = 'post-1';
      const actorId = 'actor-1';

      prismaServiceMock.post.findUnique.mockResolvedValue({ id: postId, likesCount: 5 });
      prismaServiceMock.postLike.createMany.mockResolvedValue({ count: 0 }); // 0 new likes (duplicate)

      await service.likePost(postId, actorId);

      // post.update should NOT have been called because count: 0
      expect(prismaServiceMock.post.update).not.toHaveBeenCalled();
    });

    it('should throw if post not found', async () => {
      const postId = 'post-nonexistent';
      const actorId = 'actor-1';

      prismaServiceMock.post.findUnique.mockResolvedValue(null);

      await expect(service.likePost(postId, actorId)).rejects.toThrow(NotFoundException);
    });
  });

  describe('unlikePost', () => {
    it('should decrement counter when unlike is successful', async () => {
      const postId = 'post-1';
      const actorId = 'actor-1';

      prismaServiceMock.postLike.findUnique.mockResolvedValue({
        postId,
        actorId,
      });

      prismaServiceMock.postLike.delete.mockResolvedValue({ postId, actorId });
      prismaServiceMock.post.update.mockResolvedValue({ likesCount: 4 });

      const result = await service.unlikePost(postId, actorId);

      expect(prismaServiceMock.postLike.delete).toHaveBeenCalledWith({
        where: { postId_actorId: { postId, actorId } },
      });
      expect(prismaServiceMock.post.update).toHaveBeenCalledWith({
        where: { id: postId },
        data: { likesCount: { decrement: 1 } },
      });
      expect(result.success).toBe(true);
    });

    it('should throw if like not found', async () => {
      const postId = 'post-1';
      const actorId = 'actor-1';

      prismaServiceMock.postLike.findUnique.mockResolvedValue(null);

      await expect(service.unlikePost(postId, actorId)).rejects.toThrow(NotFoundException);
    });
  });

  describe('addComment', () => {
    it('should add comment and increment counter', async () => {
      const postId = 'post-1';
      const actorId = 'actor-1';
      const content = 'Nice post!';

      prismaServiceMock.post.findUnique.mockResolvedValue({ id: postId, commentsCount: 2 });
      prismaServiceMock.postComment.create.mockResolvedValue({
        id: 'comment-1',
        content,
        authorActorId: actorId,
      });
      prismaServiceMock.post.update.mockResolvedValue({ commentsCount: 3 });

      const result = await service.addComment(postId, actorId, content);

      expect(rateLimiterMock.checkComment).toHaveBeenCalledWith(actorId);
      expect(result.id).toBe('comment-1');
    });

    it('should throw if post not found when adding comment', async () => {
      const postId = 'post-nonexistent';
      const actorId = 'actor-1';

      prismaServiceMock.post.findUnique.mockResolvedValue(null);

      await expect(service.addComment(postId, actorId, 'comment')).rejects.toThrow(NotFoundException);
    });
  });

  describe('deleteComment', () => {
    it('should delete comment and decrement counter', async () => {
      const commentId = 'comment-1';
      const postId = 'post-1';
      const actorId = 'actor-1';

      prismaServiceMock.postComment.findUnique.mockResolvedValue({
        id: commentId,
        postId,
        authorActorId: actorId,
      });

      prismaServiceMock.postComment.delete.mockResolvedValue({ postId });
      prismaServiceMock.post.update.mockResolvedValue({ commentsCount: 1 });

      const result = await service.deleteComment(commentId, actorId);

      expect(prismaServiceMock.postComment.delete).toHaveBeenCalled();
      expect(result.success).toBe(true);
    });

    it('should not allow delete if not author', async () => {
      const commentId = 'comment-1';
      const actorId = 'actor-wrong';

      prismaServiceMock.postComment.findUnique.mockResolvedValue({
        id: commentId,
        authorActorId: 'actor-1',
      });

      await expect(service.deleteComment(commentId, actorId)).rejects.toThrow(ForbiddenException);
    });
  });
});
