import {
    AddXpDto,
    CreateProfileDto,
    CreateUserSettingsDto,
    UpdateProfileDto,
    UpdateUserSettingsDto,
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
    UseGuards,
} from '@nestjs/common';
import { ApiOperation, ApiParam, ApiQuery, ApiResponse, ApiTags } from '@nestjs/swagger';
import { ProfileInternalAuthGuard } from '../guards/profile-internal-auth.guard';
import { IndividualService } from './individual.service';

@ApiTags('Individual Profiles')
@Controller('individual')
export class IndividualController {
  constructor(private readonly individualService: IndividualService) {}

  @Post()
  @ApiOperation({ summary: 'Create a new individual profile' })
  @ApiResponse({ status: 201, description: 'Profile created successfully' })
  @ApiResponse({ status: 409, description: 'Profile already exists' })
  create(@Body() createProfileDto: CreateProfileDto) {
    return this.individualService.create(createProfileDto);
  }

  @Post('signup')
  @ApiOperation({ summary: 'Create profile + user settings for new user (called by Auth Service after verification)' })
  @ApiResponse({ status: 201, description: 'Profile and settings created successfully' })
  @ApiResponse({ status: 409, description: 'Profile already exists' })
  createProfileOnSignup(@Body() dto: { authUserId: string; email: string; displayName?: string; username?: string }) {
    return this.individualService.createProfileOnSignup(dto);
  }

  @Get('leaderboard')
  @ApiOperation({ summary: 'Get XP leaderboard' })
  @ApiQuery({ name: 'limit', required: false, type: Number, description: 'Max results (default 100)' })
  @ApiResponse({ status: 200, description: 'Leaderboard retrieved successfully' })
  getLeaderboard(@Query('limit') limit?: number) {
    return this.individualService.getLeaderboard(limit ? Number(limit) : 100);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get profile by ID' })
  @ApiParam({ name: 'id', description: 'Profile UUID' })
  @ApiResponse({ status: 200, description: 'Profile found' })
  @ApiResponse({ status: 404, description: 'Profile not found' })
  findOne(@Param('id') id: string) {
    return this.individualService.findOne(id);
  }

  @Get('auth/:authUserId')
  @ApiOperation({ summary: 'Get profile by Supabase auth user ID' })
  @ApiParam({ name: 'authUserId', description: 'Supabase auth user UUID' })
  @ApiResponse({ status: 200, description: 'Profile found' })
  @ApiResponse({ status: 404, description: 'Profile not found' })
  findByAuthUserId(@Param('authUserId') authUserId: string) {
    return this.individualService.findByAuthUserId(authUserId);
  }

  @Get('username/:username')
  @ApiOperation({ summary: 'Get profile by username' })
  @ApiParam({ name: 'username', description: 'Unique username' })
  @ApiResponse({ status: 200, description: 'Profile found' })
  @ApiResponse({ status: 404, description: 'Profile not found' })
  findByUsername(@Param('username') username: string) {
    return this.individualService.findByUsername(username);
  }

  @Get(':id/stats')
  @ApiOperation({ summary: 'Get profile statistics' })
  @ApiParam({ name: 'id', description: 'Profile UUID' })
  @ApiResponse({ status: 200, description: 'Stats retrieved successfully' })
  getStats(@Param('id') id: string) {
    return this.individualService.getStats(id);
  }

  @Get(':id/summary')
  @ApiOperation({ summary: 'Mobile-optimized profile summary — profile + actor + counts in one call' })
  @ApiParam({ name: 'id', description: 'Profile UUID' })
  @ApiResponse({ status: 200, description: 'Summary retrieved successfully' })
  @ApiResponse({ status: 404, description: 'Profile not found' })
  getSummary(@Param('id') id: string) {
    return this.individualService.getSummary(id);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update profile' })
  @ApiParam({ name: 'id', description: 'Profile UUID' })
  @ApiResponse({ status: 200, description: 'Profile updated successfully' })
  @ApiResponse({ status: 404, description: 'Profile not found' })
  @ApiResponse({ status: 409, description: 'Username already taken' })
  update(@Param('id') id: string, @Body() updateProfileDto: UpdateProfileDto) {
    return this.individualService.update(id, updateProfileDto);
  }

  @Post(':id/xp')
  @UseGuards(ProfileInternalAuthGuard)
  @ApiOperation({ summary: 'Add XP to profile' })
  @ApiParam({ name: 'id', description: 'Profile UUID' })
  @ApiResponse({ status: 200, description: 'XP added successfully' })
  @ApiResponse({ status: 404, description: 'Profile not found' })
  addXp(@Param('id') id: string, @Body() addXpDto: AddXpDto) {
    return this.individualService.addXp(id, addXpDto);
  }

  @Post(':id/settings')
  @ApiOperation({ summary: 'Create user settings' })
  @ApiParam({ name: 'id', description: 'Profile UUID' })
  @ApiResponse({ status: 201, description: 'Settings created successfully' })
  @ApiResponse({ status: 409, description: 'Settings already exist' })
  createSettings(@Param('id') id: string, @Body() dto: CreateUserSettingsDto) {
    return this.individualService.createSettings({ ...dto, profileId: id });
  }

  @Get(':id/settings')
  @ApiOperation({ summary: 'Get user settings' })
  @ApiParam({ name: 'id', description: 'Profile UUID' })
  @ApiResponse({ status: 200, description: 'Settings retrieved successfully' })
  @ApiResponse({ status: 404, description: 'Settings not found' })
  getSettings(@Param('id') id: string) {
    return this.individualService.getSettings(id);
  }

  @Patch(':id/settings')
  @ApiOperation({ summary: 'Update user settings' })
  @ApiParam({ name: 'id', description: 'Profile UUID' })
  @ApiResponse({ status: 200, description: 'Settings updated successfully' })
  @ApiResponse({ status: 404, description: 'Settings not found' })
  updateSettings(@Param('id') id: string, @Body() dto: UpdateUserSettingsDto) {
    return this.individualService.updateSettings(id, dto);
  }

  @Delete(':id')
  @UseGuards(ProfileInternalAuthGuard)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Delete profile and linked account data' })
  @ApiParam({ name: 'id', description: 'Profile UUID' })
  @ApiResponse({ status: 200, description: 'Profile deleted successfully' })
  @ApiResponse({ status: 404, description: 'Profile not found' })
  remove(@Param('id') id: string) {
    return this.individualService.remove(id);
  }

  // ===========================
  // ADMIN ENDPOINTS
  // ===========================

  @Get('admin/all')
  @ApiOperation({ summary: '[ADMIN] List all profiles with filters and pagination' })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiQuery({ name: 'role', required: false, type: String })
  @ApiQuery({ name: 'status', required: false, type: String })
  @ApiQuery({ name: 'search', required: false, type: String, description: 'Search by username, displayName or authUserId' })
  @ApiResponse({ status: 200, description: 'Profiles retrieved successfully' })
  findAllAdmin(
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('role') role?: string,
    @Query('status') status?: string,
    @Query('search') search?: string,
  ) {
    return this.individualService.findAllAdmin({
      page: page ? Number(page) : undefined,
      limit: limit ? Number(limit) : undefined,
      role,
      status,
      search,
    });
  }

  @Patch('admin/:id/activate')
  @UseGuards(ProfileInternalAuthGuard)
  @ApiOperation({ summary: '[ADMIN] Activate profile (set actor status to ACTIVE)' })
  @ApiParam({ name: 'id', description: 'Profile UUID' })
  @ApiResponse({ status: 200, description: 'Profile activated successfully' })
  @ApiResponse({ status: 404, description: 'Profile or actor not found' })
  activateProfile(@Param('id') id: string) {
    return this.individualService.activateProfile(id);
  }

  @Patch('admin/:id/suspend')
  @UseGuards(ProfileInternalAuthGuard)
  @ApiOperation({ summary: '[ADMIN] Suspend profile (set actor status to SUSPENDED)' })
  @ApiParam({ name: 'id', description: 'Profile UUID' })
  @ApiResponse({ status: 200, description: 'Profile suspended successfully' })
  @ApiResponse({ status: 404, description: 'Profile or actor not found' })
  suspendProfile(@Param('id') id: string) {
    return this.individualService.suspendProfile(id);
  }

  @Patch('admin/:id/role')
  @UseGuards(ProfileInternalAuthGuard)
  @ApiOperation({ summary: '[ADMIN] Change profile role' })
  @ApiParam({ name: 'id', description: 'Profile UUID' })
  @ApiResponse({ status: 200, description: 'Role changed successfully' })
  @ApiResponse({ status: 404, description: 'Profile or actor not found' })
  changeRole(@Param('id') id: string, @Body() body: { role: string }) {
    return this.individualService.changeRole(id, body.role);
  }
}

