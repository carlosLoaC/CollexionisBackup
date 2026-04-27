import {
    Body,
    Controller,
    Delete,
    Get,
    Logger,
    Param,
    Patch,
    Post,
    Query,
    Req,
} from '@nestjs/common';
import { ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { Request } from 'express';
  import { resolveRequiredActorIdFromRequest } from '../common/auth-context.util';
import { StructuredLogger, createLogEntry } from '../structured-logger';
import { BlockUserDto, FollowActorDto, RespondFriendRequestDto, SendFriendRequestDto } from './friends.dto';
import { FriendsService } from './friends.service';

@ApiTags('Friends')
@Controller('social/friends')
export class FriendsController {
  private readonly logger = new Logger(FriendsController.name);
  private readonly structuredLogger = new StructuredLogger();

  constructor(private readonly friendsService: FriendsService) {}

  private resolveActorId(req: Request): string {
    return resolveRequiredActorIdFromRequest(req, this.logger, 'friends');
  }

  // ─── Friend Requests ─────────────────────────────────────────────────────────

  /** POST /social/friends/request  — Send friend request */
  @Post('request')
  @ApiOperation({ summary: 'Send friend request' })
  async sendRequest(@Req() req: Request, @Body() dto: SendFriendRequestDto) {
    const actorId = this.resolveActorId(req);
    const correlationId = (req.headers['x-correlation-id'] as string) || this.generateCorrelationId();

    try {
      this.structuredLogger.log(
        createLogEntry('friend_request_send', 'initiated', actorId, {
          correlationId,
          resource: 'friendship',
          resourceId: dto.toActorId,
        }),
      );

      const result = await this.friendsService.sendRequest(actorId, dto.toActorId);

      this.structuredLogger.log(
        createLogEntry('friend_request_send', 'completed', actorId, {
          correlationId,
          resource: 'friendship',
          resourceId: dto.toActorId,
          details: { status: result.Status },
        }),
      );

      return result;
    } catch (error) {
      this.structuredLogger.error(
        createLogEntry('friend_request_send', 'error', actorId, {
          correlationId,
          resource: 'friendship',
          resourceId: dto.toActorId,
          error: error instanceof Error ? error.message : String(error),
        }) as any,
      );
      throw error;
    }
  }

  /** PATCH /social/friends/:id/respond  — Accept or reject */
  @Patch(':id/respond')
  @ApiOperation({ summary: 'Accept or reject a friend request' })
  async respondToRequest(
    @Req() req: Request,
    @Param('id') id: string,
    @Body() dto: RespondFriendRequestDto,
  ) {
    const actorId = this.resolveActorId(req);
    return this.friendsService.respondToRequest(id, actorId, dto.status);
  }

  /** POST /social/friends/block  — Block a user */
  @Post('block')
  @ApiOperation({ summary: 'Block a user' })
  async blockUser(@Req() req: Request, @Body() dto: BlockUserDto) {
    const actorId = this.resolveActorId(req);
    const correlationId = (req.headers['x-correlation-id'] as string) || this.generateCorrelationId();

    try {
      this.structuredLogger.log(
        createLogEntry('user_block', 'initiated', actorId, {
          correlationId,
          resource: 'block',
          resourceId: dto.toActorId,
        }),
      );

      const result = await this.friendsService.blockUser(actorId, dto.toActorId);

      this.structuredLogger.log(
        createLogEntry('user_block', 'completed', actorId, {
          correlationId,
          resource: 'block',
          resourceId: dto.toActorId,
        }),
      );

      return result;
    } catch (error) {
      this.structuredLogger.error(
        createLogEntry('user_block', 'error', actorId, {
          correlationId,
          resource: 'block',
          resourceId: dto.toActorId,
          error: error instanceof Error ? error.message : String(error),
        }) as any,
      );
      throw error;
    }
  }

  /** DELETE /social/friends/:id  — Remove friendship */
  @Delete(':id')
  @ApiOperation({ summary: 'Remove a friendship' })
  async removeFriend(@Req() req: Request, @Param('id') id: string) {
    const actorId = this.resolveActorId(req);
    return this.friendsService.removeFriend(id, actorId);
  }

  /** GET /social/friends  — List accepted friends */
  @Get()
  @ApiOperation({ summary: 'List accepted friends' })
  @ApiQuery({ name: 'page', required: false })
  @ApiQuery({ name: 'limit', required: false })
  async listFriends(
    @Req() req: Request,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    const actorId = this.resolveActorId(req);
    return { data: await this.friendsService.listFriends(actorId, Number(page ?? 1), Number(limit ?? 20)) };
  }

  /** GET /social/friends/pending/received  — Incoming requests */
  @Get('pending/received')
  @ApiOperation({ summary: 'List incoming friend requests' })
  async listPendingReceived(@Req() req: Request) {
    const actorId = this.resolveActorId(req);
    return { data: await this.friendsService.listPendingReceived(actorId) };
  }

  /** GET /social/friends/pending/sent  — Outgoing requests */
  @Get('pending/sent')
  @ApiOperation({ summary: 'List outgoing friend requests' })
  async listPendingSent(@Req() req: Request) {
    const actorId = this.resolveActorId(req);
    return { data: await this.friendsService.listPendingSent(actorId) };
  }

  /** GET /social/friends/status/:targetId  — Friendship status with a specific user */
  @Get('status/:targetId')
  @ApiOperation({ summary: 'Get friendship status with another user' })
  async getFriendshipStatus(@Req() req: Request, @Param('targetId') targetId: string) {
    const actorId = this.resolveActorId(req);
    return this.friendsService.getFriendshipStatus(actorId, targetId);
  }

  // ─── Follow / Unfollow ───────────────────────────────────────────────────────

  /** POST /social/friends/follow  — Follow a user */
  @Post('follow')
  @ApiOperation({ summary: 'Follow a user (unidirectional)' })
  async follow(@Req() req: Request, @Body() dto: FollowActorDto) {
    const actorId = this.resolveActorId(req);
    const correlationId = (req.headers['x-correlation-id'] as string) || this.generateCorrelationId();

    try {
      this.structuredLogger.log(
        createLogEntry('user_follow', 'initiated', actorId, {
          correlationId,
          resource: 'follow',
          resourceId: dto.followingActorId,
        }),
      );

      const result = await this.friendsService.follow(actorId, dto.followingActorId);

      this.structuredLogger.log(
        createLogEntry('user_follow', 'completed', actorId, {
          correlationId,
          resource: 'follow',
          resourceId: dto.followingActorId,
        }),
      );

      return result;
    } catch (error) {
      this.structuredLogger.error(
        createLogEntry('user_follow', 'error', actorId, {
          correlationId,
          resource: 'follow',
          resourceId: dto.followingActorId,
          error: error instanceof Error ? error.message : String(error),
        }) as any,
      );
      throw error;
    }
  }

  private generateCorrelationId(): string {
    return `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
  }

  /** DELETE /social/friends/follow/:followingId  — Unfollow */
  @Delete('follow/:followingId')
  @ApiOperation({ summary: 'Unfollow a user' })
  async unfollow(@Req() req: Request, @Param('followingId') followingId: string) {
    const actorId = this.resolveActorId(req);
    return this.friendsService.unfollow(actorId, followingId);
  }

  /** GET /social/friends/followers  — Who follows me */
  @Get('followers')
  @ApiOperation({ summary: 'Get my followers' })
  @ApiQuery({ name: 'page', required: false })
  @ApiQuery({ name: 'limit', required: false })
  async getFollowers(
    @Req() req: Request,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    const actorId = this.resolveActorId(req);
    return { data: await this.friendsService.getFollowers(actorId, Number(page ?? 1), Number(limit ?? 20)) };
  }

  /** GET /social/friends/following  — Who I follow */
  @Get('following')
  @ApiOperation({ summary: 'Get who I follow' })
  @ApiQuery({ name: 'page', required: false })
  @ApiQuery({ name: 'limit', required: false })
  async getFollowing(
    @Req() req: Request,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    const actorId = this.resolveActorId(req);
    return { data: await this.friendsService.getFollowing(actorId, Number(page ?? 1), Number(limit ?? 20)) };
  }
}
