import {
    AcquisitionType,
    CreateUserItemVersionDto,
    ItemCondition,
    OwnershipStatus,
    UpdateUserItemVersionDto,
} from '@collexionis/lib/dtos';
import {
    Body,
    Controller,
    Delete,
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
import { UserItemVersionService } from './user_item_version.service';

@ApiTags('inventory/user-item-versions')
@Controller('inventory/user-item-versions')
export class UserItemVersionController {
  constructor(
    private readonly userItemVersionService: UserItemVersionService,
  ) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Create a new user item version ownership' })
  @ApiResponse({ status: 201, description: 'User item version created successfully' })
  async create(
    @Req() req: Request,
    @Body() dto: CreateUserItemVersionDto,
    @Query('lite') lite?: string,
  ) {
    const actorId = resolveActorId(req);
    const liteMode = String(lite || '').trim() === '1' || String(lite || '').trim().toLowerCase() === 'true';
    return this.userItemVersionService.create({ ...dto, UserId: actorId }, { lite: liteMode });
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get user item version by ID' })
  @ApiResponse({ status: 200, description: 'User item version found' })
  @ApiResponse({ status: 404, description: 'User item version not found' })
  async findById(@Param('id') id: string) {
    return this.userItemVersionService.findById(id);
  }

  @Get()
  @ApiOperation({ summary: 'Get user item versions with optional filters' })
  @ApiResponse({ status: 200, description: 'User item versions retrieved' })
  async findByUser(
    @Req() req: Request,
    @Query('userId') userId: string,
    @Query('status') status?: OwnershipStatus,
    @Query('condition') condition?: ItemCondition,
    @Query('acquisitionType') acquisitionType?: AcquisitionType,
  ) {
    const resolvedUserId = resolveActorId(req);
    return this.userItemVersionService.findByUser(
      resolvedUserId,
      status,
      condition,
      acquisitionType,
    );
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update user item version' })
  @ApiResponse({ status: 200, description: 'User item version updated successfully' })
  @ApiResponse({ status: 404, description: 'User item version not found' })
  async update(
    @Param('id') id: string,
    @Body() dto: UpdateUserItemVersionDto,
  ) {
    return this.userItemVersionService.update(id, dto);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete user item version' })
  @ApiResponse({
    status: 204,
    description: 'User item version deleted successfully',
  })
  @ApiResponse({ status: 404, description: 'User item version not found' })
  async delete(@Param('id') id: string) {
    return this.userItemVersionService.delete(id);
  }

  @Get('/by-user/:userId')
  @ApiOperation({ summary: 'Get all item versions for a specific user' })
  @ApiResponse({ status: 200, description: 'User item versions retrieved' })
  async findAllByUser(@Req() req: Request, @Param('userId') userId: string) {
    const resolvedUserId = resolveActorId(req);
    return this.userItemVersionService.findByUser(resolvedUserId);
  }

  @Get('/stats/user/:userId')
  @ApiOperation({ summary: 'Get user item version statistics' })
  @ApiResponse({ status: 200, description: 'User item version stats retrieved' })
  async getUserStats(@Req() req: Request, @Param('userId') userId: string) {
    const resolvedUserId = resolveActorId(req);
    return this.userItemVersionService.getUserItemVersionStats(resolvedUserId);
  }

  @Get('/by-version/:versionId/:userId')
  @ApiOperation({ summary: 'Get all copies of a specific item version owned by a user' })
  @ApiResponse({ status: 200, description: 'User item version copies retrieved' })
  async findByVersionAndUser(
    @Req() req: Request,
    @Param('versionId') versionId: string,
    @Param('userId') userId: string,
  ) {
    const resolvedUserId = resolveActorId(req);
    return this.userItemVersionService.findByVersionAndUser(versionId, resolvedUserId);
  }

  @Get('/by-status/:status')
  @ApiOperation({ summary: 'Get all user item versions by status' })
  @ApiResponse({ status: 200, description: 'User item versions retrieved' })
  async findByStatus(@Param('status') status: OwnershipStatus) {
    return this.userItemVersionService.findByStatus(status);
  }

  @Get('/by-condition/:condition')
  @ApiOperation({ summary: 'Get all user item versions by condition' })
  @ApiResponse({ status: 200, description: 'User item versions retrieved' })
  async findByCondition(@Param('condition') condition: ItemCondition) {
    return this.userItemVersionService.findByCondition(condition);
  }

  @Get('/by-acquisition/:acquisitionType')
  @ApiOperation({ summary: 'Get all user item versions by acquisition type' })
  @ApiResponse({ status: 200, description: 'User item versions retrieved' })
  async findByAcquisitionType(
    @Param('acquisitionType') acquisitionType: AcquisitionType,
  ) {
    return this.userItemVersionService.findByAcquisitionType(acquisitionType);
  }
}
