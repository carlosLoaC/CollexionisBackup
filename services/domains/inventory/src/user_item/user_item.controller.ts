import {
    AcquisitionType,
    BulkCreateUserItemsDto,
    CreateUserItemDto,
    ItemCondition,
    OwnershipStatus,
    UpdateUserItemDto,
} from '@collexionis/lib/dtos';
import { NotificationType } from '@collexionis/lib/enums';
import { dispatchSystemNotification } from '@collexionis/lib/nestjs';
import {
    Body,
    Controller,
    Delete,
  ForbiddenException,
    Get,
  Headers,
    HttpCode,
    HttpStatus,
  Logger,
    Param,
    Patch,
    Post,
    Query,
    Req,
  UnauthorizedException
} from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { Request } from 'express';
import { resolveActorId } from '../common/identity/resolve-actor-id';
import { UserItemService } from './user_item.service';

@ApiTags('inventory/user-items')
@Controller('inventory/user-items')
export class UserItemController {
  private readonly logger = new Logger(UserItemController.name);

  constructor(private readonly userItemService: UserItemService) {}

  /**
   * Internal endpoint: flag every classified-or-unclassified copy of an Item
   * as `Unclassified`, so the owner re-picks the appropriate ItemVersion.
   *
   * Triggered by wiki/governance after a NEW ItemVersion is approved for an
   * Item that already has UserItems in circulation. Auth: x-system-key header.
   *
   * Side effect: dispatches `INVENTORY_NEEDS_RECLASSIFICATION` push to every
   * affected owner so the mobile UI can surface the aura/pulse pattern in the
   * Variants tab.
   */
  @Post('internal/mark-reclassification')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Internal: mark item copies as Unclassified after a new version is approved' })
  @ApiResponse({ status: 200, description: 'Reclassification triggered' })
  async markReclassification(
    @Headers('x-system-key') systemKey: string,
    @Body() body: { itemId: string; itemVersionId?: string; actorId?: string },
  ) {
    const expected = process.env.SYSTEM_API_KEY || '';
    if (!expected || String(systemKey || '').trim() !== expected) {
      throw new UnauthorizedException('Invalid system key');
    }

    const itemId = String(body?.itemId || '').trim();
    if (!itemId) {
      throw new ForbiddenException('itemId is required');
    }

    const affected = await this.userItemService.markItemsForReclassification(
      itemId,
      body?.actorId,
    );

    // Fire-and-forget per-user notification. Notifications are
    // informational; failure must not break the governance approval flow.
    if (affected.length > 0) {
      void dispatchSystemNotification(
        {
          recipientIds: affected.map((row) => row.userId),
          type: NotificationType.INVENTORY_NEEDS_RECLASSIFICATION,
          title: 'Nueva versión disponible',
          body: 'Se aprobó una nueva variante de un item que tienes. Toca para clasificarlo.',
          actionUrl: `collexionis://variants?itemId=${encodeURIComponent(itemId)}`,
          pushData: {
            type: NotificationType.INVENTORY_NEEDS_RECLASSIFICATION,
            itemId,
            itemVersionId: body?.itemVersionId ?? null,
          },
        },
        {
          logger: {
            warn: (message: string) =>
              this.logger.warn(`[reclassification:notify] ${message}`),
          },
        },
      ).catch((err) =>
        this.logger.warn(
          `[reclassification:notify] dispatch failed: ${err instanceof Error ? err.message : String(err)}`,
        ),
      );
    }

    return { ok: true, affectedUsers: affected.length, totalCopies: affected.reduce((s, r) => s + r.count, 0) };
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Create a new user item ownership' })
  @ApiResponse({ status: 201, description: 'User item created successfully' })
  async create(
    @Req() req: Request,
    @Body() dto: CreateUserItemDto,
    @Query('lite') lite?: string,
  ) {
    const actorId = resolveActorId(req);
    const liteMode = String(lite || '').trim() === '1' || String(lite || '').trim().toLowerCase() === 'true';
    return this.userItemService.create({ ...dto, UserId: actorId }, { lite: liteMode });
  }

  @Post('batch')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Bulk create user items (debounced checklist flow)' })
  @ApiResponse({ status: 201, description: 'User items created in a single transaction' })
  async createBatch(
    @Req() req: Request,
    @Body() dto: BulkCreateUserItemsDto,
  ) {
    const actorId = resolveActorId(req);
    return this.userItemService.bulkCreate(dto, actorId);
  }

  @Get('marketplace')
  @ApiOperation({ summary: 'Mobile-optimized marketplace feed — items available for sale/trade/auction (thin payload)' })
  @ApiResponse({ status: 200, description: 'Marketplace items retrieved' })
  async getMarketplace(
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('status') status?: string,
  ) {
    return this.userItemService.findMarketplace({
      page: page ? Number(page) : undefined,
      limit: limit ? Number(limit) : undefined,
      status,
    });
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get user item by ID' })
  @ApiResponse({ status: 200, description: 'User item found' })
  @ApiResponse({ status: 404, description: 'User item not found' })
  async findById(@Param('id') id: string) {
    return this.userItemService.findById(id);
  }

  @Get()
  @ApiOperation({ summary: 'Get user items with optional filters' })
  @ApiResponse({ status: 200, description: 'User items retrieved' })
  async findByUser(
    @Req() req: Request,
    @Query('userId') userId: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('userCollectionId') userCollectionId?: string,
    @Query('collectionId') collectionId?: string,
    @Query('itemId') itemId?: string,
    @Query('status') status?: OwnershipStatus,
    @Query('condition') condition?: ItemCondition,
    @Query('acquisitionType') acquisitionType?: AcquisitionType,
  ) {
    const resolvedUserId = resolveActorId(req);
    if (userId && String(userId).trim() !== resolvedUserId) {
      throw new ForbiddenException('Cannot query items for another user');
    }
    const parsedPage = page && !Number.isNaN(Number(page)) ? Number(page) : undefined;
    const parsedLimit = limit && !Number.isNaN(Number(limit)) ? Number(limit) : undefined;
    return this.userItemService.findByUser(
      resolvedUserId,
      status,
      condition,
      acquisitionType,
      {
        page: parsedPage,
        limit: parsedLimit,
        userCollectionId,
        collectionId,
        itemId,
      },
    );
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update user item' })
  @ApiResponse({ status: 200, description: 'User item updated successfully' })
  @ApiResponse({ status: 404, description: 'User item not found' })
  async update(@Req() req: Request, @Param('id') id: string, @Body() dto: UpdateUserItemDto) {
    const actorId = resolveActorId(req);
    return this.userItemService.update(id, dto, actorId);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete user item' })
  @ApiResponse({ status: 204, description: 'User item deleted successfully' })
  @ApiResponse({ status: 404, description: 'User item not found' })
  async delete(@Req() req: Request, @Param('id') id: string) {
    const actorId = resolveActorId(req);
    return this.userItemService.delete(id, actorId);
  }

  @Get('/collection/:collectionId')
  @ApiOperation({ summary: 'Get collection items with pre-calculated user data (actor from header)' })
  @ApiResponse({ status: 200, description: 'Collection items with user data retrieved' })
  async getCollectionItemsWithUserDataByActor(
    @Req() req: Request,
    @Param('collectionId') collectionId: string,
    @Query('userCollectionId') userCollectionId?: string,
  ) {
    const resolvedUserId = resolveActorId(req);
    return this.userItemService.getCollectionItemsWithUserData(
      resolvedUserId,
      collectionId,
      userCollectionId,
    );
  }

  @Get('/collection/:collectionId/:userId')
  @ApiOperation({ summary: 'Get collection items with pre-calculated user data' })
  @ApiResponse({ status: 200, description: 'Collection items with user data retrieved' })
  async getCollectionItemsWithUserData(
    @Req() req: Request,
    @Param('collectionId') collectionId: string,
    @Param('userId') userId: string,
    @Query('userCollectionId') userCollectionId?: string,
  ) {
    const resolvedUserId = resolveActorId(req);
    return this.userItemService.getCollectionItemsWithUserData(
      resolvedUserId,
      collectionId,
      userCollectionId,
    );
  }

  @Get('/by-user/:userId')
  @ApiOperation({ summary: 'Get all items for a specific user' })
  @ApiResponse({ status: 200, description: 'User items retrieved' })
  async findAllByUser(@Req() req: Request, @Param('userId') userId: string) {
    const resolvedUserId = resolveActorId(req);
    return this.userItemService.findByUser(resolvedUserId);
  }

  @Get('/stats/user/:userId')
  @ApiOperation({ summary: 'Get user item statistics' })
  @ApiResponse({ status: 200, description: 'User item stats retrieved' })
  async getUserStats(@Req() req: Request, @Param('userId') userId: string) {
    const resolvedUserId = resolveActorId(req);
    return this.userItemService.getUserItemStats(resolvedUserId);
  }

  @Get('/by-status/:status')
  @ApiOperation({ summary: 'Get all user items by status' })
  @ApiResponse({ status: 200, description: 'User items retrieved' })
  async findByStatus(@Param('status') status: OwnershipStatus) {
    return this.userItemService.findByStatus(status);
  }

  @Get('/by-item/:itemId/:userId')
  @ApiOperation({ summary: 'Get all copies of a specific item owned by a user' })
  @ApiResponse({ status: 200, description: 'User item copies retrieved' })
  async findByItemAndUser(
    @Req() req: Request,
    @Param('itemId') itemId: string,
    @Param('userId') userId: string,
  ) {
    const resolvedUserId = resolveActorId(req);
    return this.userItemService.findByItemAndUser(itemId, resolvedUserId);
  }

  @Get('/by-condition/:condition')
  @ApiOperation({ summary: 'Get all user items by condition' })
  @ApiResponse({ status: 200, description: 'User items retrieved' })
  async findByCondition(@Param('condition') condition: ItemCondition) {
    return this.userItemService.findByCondition(condition);
  }

  @Get('/by-acquisition/:acquisitionType')
  @ApiOperation({ summary: 'Get all user items by acquisition type' })
  @ApiResponse({ status: 200, description: 'User items retrieved' })
  async findByAcquisitionType(
    @Param('acquisitionType') acquisitionType: AcquisitionType,
  ) {
    return this.userItemService.findByAcquisitionType(acquisitionType);
  }

  @Post(':id/move')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Move a UserItem to another UserCollection of the same template' })
  @ApiResponse({ status: 200, description: 'Item moved' })
  async moveItem(
    @Req() req: Request,
    @Param('id') id: string,
    @Body() body: { targetUserCollectionId: string },
  ) {
    const actorId = resolveActorId(req);
    const target = String(body?.targetUserCollectionId || '').trim();
    if (!target) {
      throw new ForbiddenException('targetUserCollectionId is required');
    }
    return this.userItemService.moveToUserCollection(id, target, actorId);
  }

  @Post(':id/gift')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Gift a UserItem to another actor (friend or clan member)' })
  @ApiResponse({ status: 200, description: 'Item gifted' })
  async giftItem(
    @Req() req: Request,
    @Param('id') id: string,
    @Body() body: { recipientActorId: string },
  ) {
    const actorId = resolveActorId(req);
    const recipient = String(body?.recipientActorId || '').trim();
    if (!recipient) {
      throw new ForbiddenException('recipientActorId is required');
    }
    return this.userItemService.giftToActor(id, recipient, actorId);
  }

  @Patch(':id/purchase-price')
  @ApiOperation({ summary: 'Set the per-item purchase price (appraisal)' })
  @ApiResponse({ status: 200, description: 'Purchase price updated' })
  async setPurchasePrice(
    @Req() req: Request,
    @Param('id') id: string,
    @Body() body: { price: number | null; currency?: string },
  ) {
    const actorId = resolveActorId(req);
    const rawPrice = body?.price;
    const price = rawPrice === null || rawPrice === undefined ? null : Number(rawPrice);
    if (price !== null && (!Number.isFinite(price) || price < 0)) {
      throw new ForbiddenException('Invalid price');
    }
    return this.userItemService.setPurchasePrice(id, price, body?.currency, actorId);
  }
}
