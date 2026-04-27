import {
    AddReputationDto,
    CreateMembershipDto,
    CreateOrganizationAuthDto,
    CreateOrganizationSettingsDto,
    UpdateMembershipDto,
    UpdateOrganizationDto,
    UpdateOrganizationProfileDto,
    UpdateOrganizationSettingsDto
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
} from '@nestjs/common';
import { ApiOperation, ApiParam, ApiQuery, ApiResponse, ApiTags } from '@nestjs/swagger';
import { OrganizationService } from './organization.service';

@ApiTags('Organizations')
@Controller('organization')
export class OrganizationController {
  constructor(private readonly organizationService: OrganizationService) {}

  @Post()
  @ApiOperation({ summary: 'Create a new organization' })
  @ApiResponse({ status: 201, description: 'Organization created successfully' })
  create(@Body() createOrganizationDto: CreateOrganizationAuthDto) {
    return this.organizationService.create(createOrganizationDto);
  }

  @Get()
  @ApiOperation({ summary: 'Get all organizations' })
  @ApiQuery({ name: 'status', required: false, description: 'Filter by status' })
  @ApiQuery({ name: 'type', required: false, description: 'Filter by organization type' })
  @ApiResponse({ status: 200, description: 'Organizations retrieved successfully' })
  findAll(@Query('status') status?: string, @Query('type') type?: string) {
    return this.organizationService.findAll({ status, type });
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get organization by ID' })
  @ApiParam({ name: 'id', description: 'Organization UUID' })
  @ApiResponse({ status: 200, description: 'Organization found' })
  @ApiResponse({ status: 404, description: 'Organization not found' })
  findOne(@Param('id') id: string) {
    return this.organizationService.findOne(id);
  }

  @Get(':id/stats')
  @ApiOperation({ summary: 'Get organization statistics' })
  @ApiParam({ name: 'id', description: 'Organization UUID' })
  @ApiResponse({ status: 200, description: 'Stats retrieved successfully' })
  getStats(@Param('id') id: string) {
    return this.organizationService.getStats(id);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update organization' })
  @ApiParam({ name: 'id', description: 'Organization UUID' })
  @ApiResponse({ status: 200, description: 'Organization updated successfully' })
  @ApiResponse({ status: 404, description: 'Organization not found' })
  update(@Param('id') id: string, @Body() updateOrganizationDto: UpdateOrganizationDto) {
    return this.organizationService.update(id, updateOrganizationDto);
  }

  @Patch(':id/profile')
  @ApiOperation({ summary: 'Update organization profile' })
  @ApiParam({ name: 'id', description: 'Organization UUID' })
  @ApiResponse({ status: 200, description: 'Profile updated successfully' })
  @ApiResponse({ status: 404, description: 'Organization profile not found' })
  updateProfile(@Param('id') id: string, @Body() dto: UpdateOrganizationProfileDto) {
    return this.organizationService.updateProfile(id, dto);
  }

  @Post(':id/settings')
  @ApiOperation({ summary: 'Create organization settings' })
  @ApiParam({ name: 'id', description: 'Organization UUID' })
  @ApiResponse({ status: 201, description: 'Organization settings created successfully' })
  @ApiResponse({ status: 409, description: 'Organization settings already exist' })
  createSettings(@Param('id') id: string, @Body() dto: CreateOrganizationSettingsDto) {
    return this.organizationService.createSettings({ ...dto, organizationId: id });
  }

  @Get(':id/settings')
  @ApiOperation({ summary: 'Get organization settings' })
  @ApiParam({ name: 'id', description: 'Organization UUID' })
  @ApiResponse({ status: 200, description: 'Organization settings retrieved successfully' })
  @ApiResponse({ status: 404, description: 'Organization settings not found' })
  getSettings(@Param('id') id: string) {
    return this.organizationService.getSettings(id);
  }

  @Patch(':id/settings')
  @ApiOperation({ summary: 'Update organization settings' })
  @ApiParam({ name: 'id', description: 'Organization UUID' })
  @ApiResponse({ status: 200, description: 'Organization settings updated successfully' })
  @ApiResponse({ status: 404, description: 'Organization settings not found' })
  updateSettings(@Param('id') id: string, @Body() dto: UpdateOrganizationSettingsDto) {
    return this.organizationService.updateSettings(id, dto);
  }

  @Post('membership')
  @ApiOperation({ summary: 'Add member to organization' })
  @ApiResponse({ status: 201, description: 'Member added successfully' })
  @ApiResponse({ status: 404, description: 'Actor not found' })
  @ApiResponse({ status: 409, description: 'Membership already exists' })
  addMember(@Body() dto: CreateMembershipDto) {
    return this.organizationService.addMember(dto);
  }

  @Patch('membership/:membershipId')
  @ApiOperation({ summary: 'Update membership' })
  @ApiParam({ name: 'membershipId', description: 'Membership UUID' })
  @ApiResponse({ status: 200, description: 'Membership updated successfully' })
  @ApiResponse({ status: 404, description: 'Membership not found' })
  updateMembership(@Param('membershipId') membershipId: string, @Body() dto: UpdateMembershipDto) {
    return this.organizationService.updateMembership(membershipId, dto);
  }

  @Delete('membership/:membershipId')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Remove member from organization' })
  @ApiParam({ name: 'membershipId', description: 'Membership UUID' })
  @ApiResponse({ status: 200, description: 'Member removed successfully' })
  @ApiResponse({ status: 404, description: 'Membership not found' })
  removeMember(@Param('membershipId') membershipId: string) {
    return this.organizationService.removeMember(membershipId);
  }

  @Get('actor/:actorId/members')
  @ApiOperation({ summary: 'Get organization members' })
  @ApiParam({ name: 'actorId', description: 'Organization actor UUID' })
  @ApiResponse({ status: 200, description: 'Members retrieved successfully' })
  getMembers(@Param('actorId') actorId: string) {
    return this.organizationService.getMembers(actorId);
  }

  @Post('actor/:actorId/reputation')
  @ApiOperation({ summary: 'Add reputation to organization' })
  @ApiParam({ name: 'actorId', description: 'Organization actor UUID' })
  @ApiResponse({ status: 200, description: 'Reputation added successfully' })
  @ApiResponse({ status: 404, description: 'Organization actor not found' })
  addReputation(@Param('actorId') actorId: string, @Body() dto: AddReputationDto) {
    return this.organizationService.addReputation(actorId, dto);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Deactivate organization' })
  @ApiParam({ name: 'id', description: 'Organization UUID' })
  @ApiResponse({ status: 200, description: 'Organization deactivated successfully' })
  @ApiResponse({ status: 404, description: 'Organization not found' })
  remove(@Param('id') id: string) {
    return this.organizationService.remove(id);
  }
}
