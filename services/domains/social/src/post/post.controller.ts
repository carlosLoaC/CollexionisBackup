import {
    Body,
    Controller,
    Delete,
    Get,
    Logger,
    Param,
    Post,
    Query,
    Req,
} from '@nestjs/common';
import { ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { Request } from 'express';
  import { resolveRequiredActorIdFromRequest } from '../common/auth-context.util';
import { StructuredLogger, createLogEntry } from '../structured-logger';
import { AddCommentDto, CreatePostDto } from './post.dto';
import { PostService } from './post.service';

@ApiTags('Posts')
@Controller('social/posts')
export class PostController {
  private readonly logger = new Logger(PostController.name);
  private readonly structuredLogger = new StructuredLogger();

  constructor(private readonly postService: PostService) {}

  private resolveActorId(req: Request): string {
    return resolveRequiredActorIdFromRequest(req, this.logger, 'posts');
  }

  /** GET /social/posts  — Public feed */
  @Get()
  @ApiOperation({ summary: 'Get public post feed' })
  @ApiQuery({ name: 'page', required: false })
  @ApiQuery({ name: 'limit', required: false })
  async getPublicFeed(@Query('page') page?: string, @Query('limit') limit?: string) {
    return this.postService.getPublicFeed(Number(page ?? 1), Number(limit ?? 20));
  }

  /** GET /social/posts/clan/:clanId  — Clan feed */
  @Get('clan/:clanId')
  @ApiOperation({ summary: 'Get clan post feed' })
  @ApiQuery({ name: 'page', required: false })
  @ApiQuery({ name: 'limit', required: false })
  async getClanFeed(
    @Param('clanId') clanId: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.postService.getClanFeed(clanId, Number(page ?? 1), Number(limit ?? 20));
  }

  /** GET /social/posts/:id/comments  — Get post comments */
  @Get(':id/comments')
  @ApiOperation({ summary: 'Get post comments (threaded)' })
  @ApiQuery({ name: 'page', required: false })
  @ApiQuery({ name: 'limit', required: false })
  async getComments(
    @Param('id') id: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return { data: await this.postService.getComments(id, Number(page ?? 1), Number(limit ?? 20)) };
  }

  /** POST /social/posts  — Create post */
  @Post()
  @ApiOperation({ summary: 'Create a post' })
  async createPost(@Req() req: Request, @Body() dto: CreatePostDto) {
    const actorId = this.resolveActorId(req);
    const correlationId = (req.headers['x-correlation-id'] as string) || this.generateCorrelationId();

    try {
      this.structuredLogger.log(
        createLogEntry('post_create', 'initiated', actorId, {
          correlationId,
          resource: 'post',
        }),
      );

      const result = await this.postService.createPost(actorId, dto);

      this.structuredLogger.log(
        createLogEntry('post_create', 'completed', actorId, {
          correlationId,
          resource: 'post',
          resourceId: result.id,
        }),
      );

      return result;
    } catch (error) {
      this.structuredLogger.error(
        createLogEntry('post_create', 'error', actorId, {
          correlationId,
          resource: 'post',
          error: error instanceof Error ? error.message : String(error),
        }) as any,
      );
      throw error;
    }
  }

  /** POST /social/posts/:id/like  — Like a post */
  @Post(':id/like')
  @ApiOperation({ summary: 'Like a post' })
  async likePost(@Req() req: Request, @Param('id') id: string) {
    const actorId = this.resolveActorId(req);
    const correlationId = (req.headers['x-correlation-id'] as string) || this.generateCorrelationId();

    try {
      this.structuredLogger.log(
        createLogEntry('post_like', 'initiated', actorId, {
          correlationId,
          resource: 'post',
          resourceId: id,
        }),
      );

      const result = await this.postService.likePost(id, actorId);

      this.structuredLogger.log(
        createLogEntry('post_like', 'completed', actorId, {
          correlationId,
          resource: 'post',
          resourceId: id,
        }),
      );

      return result;
    } catch (error) {
      this.structuredLogger.error(
        createLogEntry('post_like', 'error', actorId, {
          correlationId,
          resource: 'post',
          resourceId: id,
          error: error instanceof Error ? error.message : String(error),
        }) as any,
      );
      throw error;
    }
  }

  /** Delete /social/posts/:id/like  — Unlike a post */
  @Delete(':id/like')
  @ApiOperation({ summary: 'Unlike a post' })
  async unlikePost(@Req() req: Request, @Param('id') id: string) {
    const actorId = this.resolveActorId(req);
    return this.postService.unlikePost(id, actorId);
  }

  /** POST /social/posts/:id/comments  — Add comment */
  @Post(':id/comments')
  @ApiOperation({ summary: 'Add a comment to a post' })
  async addComment(
    @Req() req: Request,
    @Param('id') id: string,
    @Body() dto: AddCommentDto,
  ) {
    const actorId = this.resolveActorId(req);
    const correlationId = (req.headers['x-correlation-id'] as string) || this.generateCorrelationId();

    try {
      this.structuredLogger.log(
        createLogEntry('post_comment', 'initiated', actorId, {
          correlationId,
          resource: 'post',
          resourceId: id,
        }),
      );

      const result = await this.postService.addComment(id, actorId, dto.content);

      this.structuredLogger.log(
        createLogEntry('post_comment', 'completed', actorId, {
          correlationId,
          resource: 'post',
          resourceId: id,
          details: { commentId: result.id },
        }),
      );

      return result;
    } catch (error) {
      this.structuredLogger.error(
        createLogEntry('post_comment', 'error', actorId, {
          correlationId,
          resource: 'post',
          resourceId: id,
          error: error instanceof Error ? error.message : String(error),
        }) as any,
      );
      throw error;
    }
  }

  private generateCorrelationId(): string {
    return `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
  }

  /** DELETE /social/posts/comments/:commentId  — Delete comment */
  @Delete('comments/:commentId')
  @ApiOperation({ summary: 'Delete a comment' })
  async deleteComment(@Req() req: Request, @Param('commentId') commentId: string) {
    const actorId = this.resolveActorId(req);
    return this.postService.deleteComment(commentId, actorId);
  }

  /** DELETE /social/posts/:id  — Delete post */
  @Delete(':id')
  @ApiOperation({ summary: 'Delete a post' })
  async deletePost(@Req() req: Request, @Param('id') id: string) {
    const actorId = this.resolveActorId(req);
    return this.postService.deletePost(id, actorId);
  }
}
