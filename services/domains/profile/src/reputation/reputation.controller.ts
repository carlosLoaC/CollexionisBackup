import { Body, Controller, Get, Param, Patch, Query, UseGuards } from '@nestjs/common';
import { IsArray, IsInt, IsOptional, IsString, Max, Min } from 'class-validator';
import { ProfileInternalAuthGuard } from '../guards/profile-internal-auth.guard';
import { ReputationService, UpdateReputationDto } from './reputation.service';

class UpdateReputationBody implements UpdateReputationDto {
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(100)
  trustScore?: number;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  badges?: string[];

  @IsOptional()
  @IsString()
  reason?: string;
}

@Controller('reputation')
export class ReputationController {
  constructor(private readonly reputationService: ReputationService) {}

  @Get(':actorId')
  async getReputation(@Param('actorId') actorId: string) {
    const reputation = await this.reputationService.getReputation(actorId);
    return reputation || { message: 'No reputation found' };
  }

  @Get(':actorId/overall')
  async getOverallScore(@Param('actorId') actorId: string) {
    const stats = await this.reputationService.getReputationStats(actorId);
    return {
      score: stats.averageRating,
      stats,
    };
  }

  @Get('leaderboard/top')
  async getTopActors(@Query('limit') limit = 10) {
    return this.reputationService.getLeaderboard(Number(limit));
  }

  @Get('badge/:badge')
  async getActorsWithBadge(@Param('badge') badge: string) {
    return this.reputationService.getActorsWithBadge(badge);
  }

  @Patch(':actorId')
  @UseGuards(ProfileInternalAuthGuard)
  async updateReputation(@Param('actorId') actorId: string, @Body() dto: UpdateReputationBody) {
    return this.reputationService.updateReputation(actorId, dto);
  }

  @Patch(':actorId/completed-transaction')
  @UseGuards(ProfileInternalAuthGuard)
  async incrementCompletedTransactions(@Param('actorId') actorId: string) {
    return this.reputationService.recordCompletedTransaction(actorId);
  }

  @Patch(':actorId/trust-score')
  @UseGuards(ProfileInternalAuthGuard)
  async incrementTrustScore(
    @Param('actorId') actorId: string,
    @Query('amount') amount = 5,
    @Query('reason') reason?: string,
  ) {
    return this.reputationService.incrementTrustScore(actorId, parseInt(String(amount), 10), reason);
  }
}
