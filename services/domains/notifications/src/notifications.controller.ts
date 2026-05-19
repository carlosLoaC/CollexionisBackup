import {
    ListGovernanceNotificationsQueryDto,
    UpdateGovernanceNotificationStatusDto,
} from '@collexionis/lib/dtos';
import { GovernanceNotification } from '@collexionis/lib/contracts';
import { NotificationType } from '@collexionis/lib/enums';
import { BadRequestException, Body, Controller, Get, Headers, HttpCode, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiParam, ApiQuery, ApiResponse, ApiTags } from '@nestjs/swagger';
import { NotificationsService } from './notifications.service';

@ApiTags('notifications')
@Controller('notifications')
export class NotificationsController {
  private readonly notificationsService: NotificationsService;
  private static readonly UUID_V4_OR_V7_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

  constructor(notificationsService: NotificationsService) {
    this.notificationsService = notificationsService;
  }

  private resolveRequesterActorId(actorId?: string): string {
    const resolved = String(actorId || '').trim();
    if (!resolved || !NotificationsController.UUID_V4_OR_V7_REGEX.test(resolved)) {
      throw new BadRequestException('Valid x-actor-id header is required');
    }
    return resolved;
  }

  @Post('internal/dispatch')
  @HttpCode(200)
  @ApiOperation({ summary: 'Internal dispatch endpoint (service-to-service)' })
  async dispatchInternal(
    @Headers('x-system-key') systemKey: string,
    @Body()
    body: {
      recipientIds: string[];
      type: NotificationType;
      title: string;
      body?: string;
      actionUrl?: string;
      suggestionId?: string;
      sendPush?: boolean;
      pushData?: Record<string, unknown>;
    },
  ): Promise<{ delivered: number; pushed: number }> {
    const expectedKey = String(process.env.SYSTEM_API_KEY || '').trim();
    if (!expectedKey) {
      throw new BadRequestException('Internal dispatch is disabled: SYSTEM_API_KEY not configured');
    }
    if (expectedKey && systemKey !== expectedKey) {
      throw new BadRequestException('Invalid system key');
    }
    if (!Object.values(NotificationType).includes(body?.type as NotificationType)) {
      throw new BadRequestException('Invalid notification type');
    }

    return this.notificationsService.dispatchEvent({
      recipientIds: body?.recipientIds || [],
      type: body?.type,
      title: body?.title,
      body: body?.body,
      actionUrl: body?.actionUrl,
      suggestionId: body?.suggestionId,
      sendPush: body?.sendPush,
      pushData: body?.pushData,
    });
  }

  @Get()
  @ApiOperation({ summary: 'List notifications for authenticated actor' })
  @ApiQuery({ name: 'status', required: false, enum: ['UNREAD', 'READ', 'ARCHIVED'] })
  @ApiQuery({ name: 'page', required: false, type: 'string' })
  @ApiQuery({ name: 'limit', required: false, type: 'string' })
  @ApiResponse({ status: 200, description: 'Paginated notifications list' })
  async listNotifications(
    @Headers('x-actor-id') actorId: string,
    @Query() query: ListGovernanceNotificationsQueryDto,
  ): Promise<{
    data: GovernanceNotification[];
    pagination: { page: number; limit: number; total: number; pages: number };
  }> {
    const requesterActorId = this.resolveRequesterActorId(actorId);
    const q = query as unknown as {
      status?: string;
      page?: string;
      limit?: string;
      Status?: string;
      Page?: string;
      Limit?: string;
    };

    return this.notificationsService.listForRecipient(requesterActorId, {
      status: q.status ?? q.Status,
      page: q.page ? Number(q.page) : q.Page ? Number(q.Page) : undefined,
      limit: q.limit ? Number(q.limit) : q.Limit ? Number(q.Limit) : undefined,
    });
  }

  @Get('unread-count')
  @ApiOperation({ summary: 'Count unread notifications for authenticated actor' })
  @ApiResponse({ status: 200, description: 'Unread notifications count' })
  async unreadCount(
    @Headers('x-actor-id') actorId: string,
  ): Promise<{ unread: number }> {
    const requesterActorId = this.resolveRequesterActorId(actorId);

    return this.notificationsService.countUnreadForRecipient(requesterActorId);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update notification status for authenticated actor' })
  @ApiParam({ name: 'id', type: 'string' })
  @ApiResponse({ status: 200, description: 'Updated notification' })
  async updateNotificationStatus(
    @Param('id') id: string,
    @Headers('x-actor-id') actorId: string,
    @Body() dto: UpdateGovernanceNotificationStatusDto,
  ): Promise<GovernanceNotification> {
    const requesterActorId = this.resolveRequesterActorId(actorId);

    return this.notificationsService.updateStatus(id, requesterActorId, dto);
  }
}
