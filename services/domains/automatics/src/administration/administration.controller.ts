import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiOperation, ApiParam, ApiResponse, ApiTags } from '@nestjs/swagger';
import { ServiceAuthGuard } from '../security/service-auth.guard';
import { AdministrationService } from './administration.service';
import {
  BulkSystemSettingEntryDto,
  ListSystemSettingsQueryDto,
  SaveSystemSettingDto,
  UpdateSystemSettingDto,
} from '@collexionis/lib/dtos';

@ApiTags('administration')
@UseGuards(ServiceAuthGuard)
@Controller('api/administration')
export class AdministrationController {
  constructor(private readonly administrationService: AdministrationService) {}

  @Get('system-settings')
  @ApiOperation({ summary: 'List system settings with pagination and filters' })
  @ApiResponse({ status: 200, description: 'Paginated system settings' })
  async listSystemSettings(@Query() query: ListSystemSettingsQueryDto) {
    return this.administrationService.listSystemSettings(query);
  }

  @Get('system-settings/:key')
  @ApiOperation({ summary: 'Get a single system setting by key' })
  @ApiParam({ name: 'key', type: 'string' })
  @ApiResponse({ status: 200, description: 'System setting' })
  @ApiResponse({ status: 404, description: 'Not found' })
  async getSystemSetting(@Param('key') key: string) {
    return this.administrationService.getSystemSetting(key);
  }

  @Put('system-settings/:key')
  @ApiOperation({ summary: 'Upsert a system setting' })
  @ApiParam({ name: 'key', type: 'string' })
  @ApiResponse({ status: 200, description: 'Upserted setting' })
  async upsertSystemSetting(
    @Param('key') key: string,
    @Body() dto: SaveSystemSettingDto,
  ) {
    return this.administrationService.upsertSystemSetting(key, dto);
  }

  @Patch('system-settings/:key')
  @ApiOperation({ summary: 'Partially update a system setting' })
  @ApiParam({ name: 'key', type: 'string' })
  @ApiResponse({ status: 200, description: 'Updated setting' })
  @ApiResponse({ status: 404, description: 'Not found' })
  async updateSystemSetting(
    @Param('key') key: string,
    @Body() dto: UpdateSystemSettingDto,
  ) {
    return this.administrationService.updateSystemSetting(key, dto);
  }

  @Delete('system-settings/:key')
  @HttpCode(200)
  @ApiOperation({ summary: 'Delete a system setting' })
  @ApiParam({ name: 'key', type: 'string' })
  @ApiResponse({ status: 200, description: 'Deleted' })
  @ApiResponse({ status: 404, description: 'Not found' })
  async deleteSystemSetting(@Param('key') key: string) {
    return this.administrationService.deleteSystemSetting(key);
  }

  @Post('system-settings/bulk')
  @HttpCode(200)
  @ApiOperation({ summary: 'Bulk upsert system settings' })
  @ApiResponse({ status: 200, description: 'Bulk upsert result' })
  async bulkUpsertSystemSettings(@Body() body: { settings: BulkSystemSettingEntryDto[] }) {
    return this.administrationService.bulkUpsertSystemSettings(body.settings);
  }
}
