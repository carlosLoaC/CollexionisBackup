import { Type } from 'class-transformer';
import { IsIn, IsInt, IsNumber, IsOptional, IsString, Max, Min, MinLength } from 'class-validator';
import { BadRequestException, Body, Controller, Get, Headers, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiQuery, ApiResponse, ApiTags } from '@nestjs/swagger';
import { AdsService } from './ads.service';

class AdsPreviewQueryDto {
  @IsOptional()
  @IsIn(['feed', 'detail', 'home'])
  surface?: 'feed' | 'detail' | 'home';

  @IsOptional()
  @IsIn(['CO', 'MX', 'BR', 'AR', 'CL'])
  country?: 'CO' | 'MX' | 'BR' | 'AR' | 'CL';

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(20)
  slots = 3;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(1)
  @Max(5000)
  budgetUsd?: number;
}

class AdEventDto {
  @IsString()
  @MinLength(3)
  campaignId!: string;

  @IsString()
  @MinLength(3)
  placementId!: string;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  bidUsd?: number;
}

class ConversionEventDto {
  @IsString()
  @MinLength(3)
  campaignId!: string;

  @Type(() => Number)
  @IsNumber()
  @Min(0)
  conversionValueUsd!: number;

  @IsOptional()
  @IsString()
  goal?: string;
}

@ApiTags('Ads')
@Controller('ads')
export class AdsController {
  private static readonly UUID_V4_OR_V7_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

  constructor(private readonly adsService: AdsService) {}

  private resolveActorId(actorId?: string): string {
    const resolved = String(actorId || '').trim();
    if (!resolved || !AdsController.UUID_V4_OR_V7_REGEX.test(resolved)) {
      throw new BadRequestException('Valid x-actor-id header is required');
    }
    return resolved;
  }

  private assertInternalAuth(
    xSystemKey?: string,
    xSystemApiKey?: string,
    xServiceToken?: string,
  ) {
    const expectedSystemApiKey = String(process.env.SYSTEM_API_KEY || '').trim();
    const expectedServiceToken = String(process.env.SERVICE_TOKEN_INTERNAL || '').trim();

    const providedSystemKey = String(xSystemKey || xSystemApiKey || '').trim();
    const providedServiceToken = String(xServiceToken || '').trim();
    const systemMatched = expectedSystemApiKey && providedSystemKey && expectedSystemApiKey === providedSystemKey;
    const serviceMatched = expectedServiceToken && providedServiceToken && expectedServiceToken === providedServiceToken;

    if (!systemMatched && !serviceMatched) {
      throw new BadRequestException('Invalid internal service credential');
    }
  }

  @Get('campaigns/preview')
  @ApiOperation({ summary: 'Preview ad placements and budget split for a surface and region' })
  @ApiQuery({ name: 'surface', required: false, enum: ['feed', 'detail', 'home'] })
  @ApiQuery({ name: 'country', required: false, enum: ['CO', 'MX', 'BR', 'AR', 'CL'] })
  @ApiQuery({ name: 'slots', required: false, type: Number, example: 3 })
  @ApiQuery({ name: 'budgetUsd', required: false, type: Number, example: 120 })
  @ApiResponse({ status: 200, description: 'Ad placement preview generated' })
  previewCampaign(@Query() query: AdsPreviewQueryDto) {
    return this.adsService.previewCampaign(query);
  }

  @Post('events/impression')
  @ApiOperation({ summary: 'Track an ad impression event for an authenticated actor' })
  @ApiResponse({ status: 201, description: 'Impression tracked' })
  trackImpression(
    @Headers('x-actor-id') actorId: string,
    @Body() body: AdEventDto,
  ) {
    const resolvedActorId = this.resolveActorId(actorId);
    return this.adsService.trackImpression(resolvedActorId, body);
  }

  @Post('events/click')
  @ApiOperation({ summary: 'Track an ad click event for an authenticated actor' })
  @ApiResponse({ status: 201, description: 'Click tracked' })
  trackClick(
    @Headers('x-actor-id') actorId: string,
    @Body() body: AdEventDto,
  ) {
    const resolvedActorId = this.resolveActorId(actorId);
    return this.adsService.trackClick(resolvedActorId, body);
  }

  @Post('internal/events/conversion')
  @ApiOperation({ summary: 'Internal conversion ingestion from trusted services' })
  @ApiResponse({ status: 201, description: 'Conversion tracked' })
  trackConversion(
    @Headers('x-system-key') xSystemKey: string,
    @Headers('x-system-api-key') xSystemApiKey: string,
    @Headers('x-service-token') xServiceToken: string,
    @Body() body: ConversionEventDto,
  ) {
    this.assertInternalAuth(xSystemKey, xSystemApiKey, xServiceToken);
    return this.adsService.trackConversion(body);
  }

  @Get('performance/summary')
  @ApiOperation({ summary: 'Get ads performance summary for optimization loops' })
  @ApiQuery({ name: 'campaignId', required: false, type: String })
  @ApiQuery({ name: 'windowMinutes', required: false, type: Number, example: 60 })
  @ApiResponse({ status: 200, description: 'Performance summary generated' })
  performanceSummary(
    @Query('campaignId') campaignId?: string,
    @Query('windowMinutes') windowMinutes?: string,
  ) {
    const parsedWindowMinutes = windowMinutes ? Number(windowMinutes) : undefined;
    return this.adsService.getPerformanceSummary(campaignId, parsedWindowMinutes);
  }
}
