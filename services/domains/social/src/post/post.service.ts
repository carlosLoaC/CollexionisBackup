import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma.service';
import { RateLimiterService } from '../rate-limiter.service';
import { CreatePostDto } from './post.dto';

export { CreatePostDto };

@Injectable()
export class PostService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly rateLimiter: RateLimiterService,
  ) {}

  async createPost(authorActorId: string, dto: CreatePostDto) {
    return this.prisma.post.create({
      data: {
        authorActorId,
        clanId: dto.clanId,
        title: dto.title,
        content: dto.content,
        imageUrl: dto.imageUrl,
      },
    });
  }

  async deletePost(postId: string, actorId: string) {
    const post = await this.prisma.post.findUnique({ where: { id: postId } });
    if (!post) throw new NotFoundException('Post not found');
    if (post.authorActorId !== actorId) throw new ForbiddenException("Cannot delete another user's post");
    await this.prisma.post.delete({ where: { id: postId } });
    return { success: true };
  }

  async getPublicFeed(page = 1, limit = 20) {
    const skip = (page - 1) * limit;
    const [data, total] = await this.prisma.$transaction([
      this.prisma.post.findMany({
        where: { clanId: null },
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          authorActorId: true,
          title: true,
          content: true,
          imageUrl: true,
          likesCount: true,
          commentsCount: true,
          createdAt: true,
        },
      }),
      this.prisma.post.count({ where: { clanId: null } }),
    ]);
    return { data, total, page, limit };
  }

  async getClanFeed(clanId: string, page = 1, limit = 20) {
    const skip = (page - 1) * limit;
    const [data, total] = await this.prisma.$transaction([
      this.prisma.post.findMany({
        where: { clanId },
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          authorActorId: true,
          title: true,
          content: true,
          imageUrl: true,
          likesCount: true,
          commentsCount: true,
          createdAt: true,
        },
      }),
      this.prisma.post.count({ where: { clanId } }),
    ]);
    return { data, total, page, limit };
  }

  async likePost(postId: string, actorId: string) {
    await this.rateLimiter.checkLike(actorId);
    const post = await this.prisma.post.findUnique({ where: { id: postId } });
    if (!post) throw new NotFoundException('Post not found');

    await this.prisma.$transaction(async (tx) => {
      const result = await tx.postLike.createMany({
        data: [{ postId, actorId }],
        skipDuplicates: true,
      });
      if (result.count > 0) {
        await tx.post.update({
          where: { id: postId },
          data: { likesCount: { increment: 1 } },
        });
      }
    });
    return { success: true };
  }

  async unlikePost(postId: string, actorId: string) {
    const existing = await this.prisma.postLike.findUnique({
      where: { postId_actorId: { postId, actorId } },
    });
    if (!existing) throw new NotFoundException('Like not found');

    await this.prisma.$transaction([
      this.prisma.postLike.delete({ where: { postId_actorId: { postId, actorId } } }),
      this.prisma.post.update({
        where: { id: postId },
        data: { likesCount: { decrement: 1 } },
      }),
    ]);
    return { success: true };
  }

  async addComment(postId: string, actorId: string, content: string, parentCommentId?: string) {
    await this.rateLimiter.checkComment(actorId);
    const post = await this.prisma.post.findUnique({ where: { id: postId } });
    if (!post) throw new NotFoundException('Post not found');

    const [comment] = await this.prisma.$transaction([
      this.prisma.postComment.create({
        data: { postId, authorActorId: actorId, content, parentCommentId },
      }),
      this.prisma.post.update({
        where: { id: postId },
        data: { commentsCount: { increment: 1 } },
      }),
    ]);
    return comment;
  }

  async deleteComment(commentId: string, actorId: string) {
    const comment = await this.prisma.postComment.findUnique({ where: { id: commentId } });
    if (!comment) throw new NotFoundException('Comment not found');
    if (comment.authorActorId !== actorId) throw new ForbiddenException("Cannot delete another user's comment");

    await this.prisma.$transaction([
      this.prisma.postComment.delete({ where: { id: commentId } }),
      this.prisma.post.update({
        where: { id: comment.postId },
        data: { commentsCount: { decrement: 1 } },
      }),
    ]);
    return { success: true };
  }

  async getComments(postId: string, page = 1, limit = 20) {
    const skip = (page - 1) * limit;
    return this.prisma.postComment.findMany({
      where: { postId, parentCommentId: null },
      skip,
      take: limit,
      orderBy: { createdAt: 'asc' },
      include: {
        replies: {
          take: 5,
          orderBy: { createdAt: 'asc' },
        },
      },
    });
  }
}
