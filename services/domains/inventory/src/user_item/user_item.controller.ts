import {
    AcquisitionType,
    BulkCreateUserItemsDto,
    CreateUserItemDto,
    ItemCondition,
    OwnershipStatus,
    UpdateUserItemDto,
} from '@collexionis/lib/dtos';
import {
    Body,
    Controller,
    Delete,
  ForbiddenException,
    Get,
    HttpCode,
    HttpStatus,
    Param,
    Patch,
    Post,
    Query,
    Req
} from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { Request } from 'express';
import { resolveActorId } from '../common/identity/resolve-actor-id';
import { UserItemService } from './user_item.service';

@ApiTags('inventory/user-items')
@Controller('inventory/user-items')
export class UserItemController {
  constructor(private readonly userItemService: UserItemService) {}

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
}
