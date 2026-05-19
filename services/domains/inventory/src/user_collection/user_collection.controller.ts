import {
    AcquisitionType,
    CreateUserCollectionDto,
    ItemCondition,
    OwnershipStatus,
    UpdateUserCollectionDto,
} from '@collexionis/lib/dtos';
import {
    Body,
    Controller,
    Delete,
  ForbiddenException,
    Get,
    HttpCode,
    HttpStatus,
    Logger,
    Param,
    Patch,
    Post,
    Query,
    Req
} from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { Request } from 'express';
import { resolveActorId } from '../common/identity/resolve-actor-id';
import { UserCollectionService } from './user_collection.service';

@ApiTags('inventory/user-collections')
@Controller('inventory/user-collections')
export class UserCollectionController {
  private readonly logger = new Logger(UserCollectionController.name);

  constructor(private readonly userCollectionService: UserCollectionService) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Create a new user collection ownership' })
  @ApiResponse({ status: 201, description: 'User collection created successfully' })
  async create(
    @Req() req: Request,
    @Body() dto: CreateUserCollectionDto,
    @Query('lite') lite?: string,
  ) {
    const actorId = resolveActorId(req);
    const liteMode = String(lite || '').trim() === '1' || String(lite || '').trim().toLowerCase() === 'true';
    return this.userCollectionService.create({ ...dto, UserId: actorId }, { lite: liteMode });
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get user collection by ID' })
  @ApiResponse({ status: 200, description: 'User collection found' })
  @ApiResponse({ status: 404, description: 'User collection not found' })
  async findById(@Param('id') id: string) {
    return this.userCollectionService.findById(id);
  }

  @Get()
  @ApiOperation({ summary: 'Get user collections with optional filters' })
  @ApiResponse({ status: 200, description: 'User collections retrieved' })
  async findByUser(
    @Req() req: Request,
    @Query('userId') userId: string,
    @Query('collectionId') collectionId?: string,
    @Query('status') status?: OwnershipStatus,
    @Query('condition') condition?: ItemCondition,
    @Query('acquisitionType') acquisitionType?: AcquisitionType,
  ) {
    const resolvedUserId = resolveActorId(req);
    if (userId && String(userId).trim() !== resolvedUserId) {
      throw new ForbiddenException('Cannot query collections for another user');
    }
    this.logger.log(`[inventory] 📥 GET /user-collections - requestedUserId=${userId}, resolvedUserId=${resolvedUserId}, collectionId=${collectionId}`);

    if (collectionId) {
      return this.userCollectionService.findByUserAndCollectionMany(resolvedUserId, collectionId);
    }

    const result = await this.userCollectionService.findByUser(
      resolvedUserId,
      status,
      condition,
      acquisitionType,
    );
    this.logger.log(`[inventory] 📤 GET /user-collections result count=${Array.isArray(result) ? result.length : 0}`);
    return result;
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update user collection' })
  @ApiResponse({ status: 200, description: 'User collection updated successfully' })
  @ApiResponse({ status: 404, description: 'User collection not found' })
  async update(
    @Req() req: Request,
    @Param('id') id: string,
    @Body() dto: UpdateUserCollectionDto,
  ) {
    const actorId = resolveActorId(req);
    return this.userCollectionService.update(id, dto, actorId);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete user collection' })
  @ApiResponse({ status: 204, description: 'User collection deleted successfully' })
  @ApiResponse({ status: 404, description: 'User collection not found' })
  async delete(@Req() req: Request, @Param('id') id: string) {
    const actorId = resolveActorId(req);
    return this.userCollectionService.delete(id, actorId);
  }

  @Get('/by-user/:userId')
  @ApiOperation({ summary: 'Get all collections for a specific user' })
  @ApiResponse({ status: 200, description: 'User collections retrieved' })
  async findAllByUser(@Req() req: Request, @Param('userId') userId: string) {
    const resolvedUserId = resolveActorId(req);
    if (userId && String(userId).trim() !== resolvedUserId) {
      throw new ForbiddenException('Cannot query collections for another user');
    }
    return this.userCollectionService.findByUser(resolvedUserId);
  }

  @Get('/stats/user/:userId')
  @ApiOperation({ summary: 'Get user collection statistics' })
  @ApiResponse({ status: 200, description: 'User collection stats retrieved' })
  async getUserStats(@Req() req: Request, @Param('userId') userId: string) {
    const resolvedUserId = resolveActorId(req);
    if (userId && String(userId).trim() !== resolvedUserId) {
      throw new ForbiddenException('Cannot query stats for another user');
    }
    return this.userCollectionService.getUserCollectionStats(resolvedUserId);
  }

  @Get('/by-status/:status')
  @ApiOperation({ summary: 'Get all user collections by status' })
  @ApiResponse({ status: 200, description: 'User collections retrieved' })
  async findByStatus(@Param('status') status: OwnershipStatus) {
    return this.userCollectionService.findByStatus(status);
  }

  @Get('/by-condition/:condition')
  @ApiOperation({ summary: 'Get all user collections by condition' })
  @ApiResponse({ status: 200, description: 'User collections retrieved' })
  async findByCondition(@Param('condition') condition: ItemCondition) {
    return this.userCollectionService.findByCondition(condition);
  }

  @Get('/by-acquisition/:acquisitionType')
  @ApiOperation({ summary: 'Get all user collections by acquisition type' })
  @ApiResponse({ status: 200, description: 'User collections retrieved' })
  async findByAcquisitionType(
    @Param('acquisitionType') acquisitionType: AcquisitionType,
  ) {
    return this.userCollectionService.findByAcquisitionType(acquisitionType);
  }

  @Post(':id/move-duplicates')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Move duplicate items to another UserCollection of the same template' })
  @ApiResponse({ status: 200, description: 'Duplicates moved' })
  async moveDuplicates(
    @Req() req: Request,
    @Param('id') id: string,
    @Body() body: { targetUserCollectionId: string },
  ) {
    const actorId = resolveActorId(req);
    const target = String(body?.targetUserCollectionId || '').trim();
    if (!target) {
      throw new ForbiddenException('targetUserCollectionId is required');
    }
    return this.userCollectionService.moveDuplicates(id, target, actorId);
  }

  @Post(':id/gift')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Gift a UserCollection to another actor (friend or clan member)' })
  @ApiResponse({ status: 200, description: 'Collection gifted' })
  async giftCollection(
    @Req() req: Request,
    @Param('id') id: string,
    @Body() body: { recipientActorId: string },
  ) {
    const actorId = resolveActorId(req);
    const recipient = String(body?.recipientActorId || '').trim();
    if (!recipient) {
      throw new ForbiddenException('recipientActorId is required');
    }
    return this.userCollectionService.giftToActor(id, recipient, actorId);
  }

  /**
   * Distributes the bundle PricePaid across items marked as BundledWithCollection
   * using rarity-weighted distribution with largest-remainder rounding.
   * Only items without an existing PricePaid are targeted (unless force=true).
   */
  @Post(':id/distribute-bundle-price')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Distribute bundle PricePaid to BundledWithCollection items using rarity weighting' })
  @ApiResponse({ status: 200, description: 'Distribution result: { distributed, skipped, totalAssigned }' })
  @ApiResponse({ status: 400, description: 'Bundle PricePaid not set' })
  @ApiResponse({ status: 404, description: 'UserCollection not found' })
  async distributeBundlePrice(
    @Req() req: Request,
    @Param('id') id: string,
    @Body() body: { force?: boolean },
  ) {
    const actorId = resolveActorId(req);
    const force = body?.force === true;
    return this.userCollectionService.distributeBundlePricePaid(id, actorId, force);
  }
}
