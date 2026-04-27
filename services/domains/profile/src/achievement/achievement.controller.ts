import { CreateAchievementDto, UnlockAchievementDto } from '@collexionis/lib/dtos';
import { Body, Controller, Get, Param, Post, UseGuards } from '@nestjs/common';
import { ApiOperation, ApiParam, ApiResponse, ApiTags } from '@nestjs/swagger';
import { ProfileInternalAuthGuard } from '../guards/profile-internal-auth.guard';
import { AchievementService } from './achievement.service';

@ApiTags('Achievements')
@Controller('achievement')
export class AchievementController {
  constructor(private readonly achievementService: AchievementService) {}

  @Post()
  @ApiOperation({ summary: 'Create a new achievement' })
  @ApiResponse({ status: 201, description: 'Achievement created' })
  @ApiResponse({ status: 409, description: 'Achievement code already exists' })
  create(@Body() dto: CreateAchievementDto) {
    return this.achievementService.create(dto);
  }

  @Get()
  @ApiOperation({ summary: 'List all achievements' })
  @ApiResponse({ status: 200, description: 'List of achievements' })
  findAll() {
    return this.achievementService.findAll();
  }

  @Get('profile/:profileId')
  @ApiOperation({ summary: 'List achievements unlocked by profile' })
  @ApiParam({ name: 'profileId', description: 'Profile UUID' })
  @ApiResponse({ status: 200, description: 'List of profile achievements' })
  listProfile(@Param('profileId') profileId: string) {
    return this.achievementService.listProfileAchievements(profileId);
  }

  @Get(':code')
  @ApiOperation({ summary: 'Get achievement by code' })
  @ApiParam({ name: 'code', description: 'Achievement code' })
  @ApiResponse({ status: 200, description: 'Achievement found' })
  @ApiResponse({ status: 404, description: 'Achievement not found' })
  findOne(@Param('code') code: string) {
    return this.achievementService.findByCode(code);
  }

  @Post('unlock')
  @UseGuards(ProfileInternalAuthGuard)
  @ApiOperation({ summary: 'Unlock achievement for a profile' })
  @ApiResponse({ status: 200, description: 'Achievement unlocked' })
  @ApiResponse({ status: 404, description: 'Profile or achievement not found' })
  @ApiResponse({ status: 409, description: 'Achievement already unlocked' })
  unlock(@Body() dto: UnlockAchievementDto) {
    return this.achievementService.unlock(dto);
  }
}
