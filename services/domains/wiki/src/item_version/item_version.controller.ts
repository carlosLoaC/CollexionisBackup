import { CreateItemVersionDto } from '@collexionis/lib/dtos';
import { Body, Controller, Get, HttpCode, HttpStatus, Logger, Param, Patch, Post, Query, Req } from '@nestjs/common';
import { Request } from 'express';
import { resolveRequiredActorIdFromRequest } from '../common/auth-context.util';
import { serializeBigInt } from '../common/bigint-serializer';
import { ItemVersionService } from './item_version.service';

@Controller('wiki/item-versions')
export class ItemVersionController {
  private readonly logger = new Logger(ItemVersionController.name);

  constructor(private readonly itemVersionService: ItemVersionService) {}

  @Get(':id')
  async findById(@Param('id') id: string) {
    return serializeBigInt(await this.itemVersionService.findById(id));
  }

  @Get()
  async findByItem(@Query('itemId') itemId: string) {
    return serializeBigInt(await this.itemVersionService.findAll(itemId));
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  async create(@Body() dto: CreateItemVersionDto, @Req() req: Request) {
    const actorId = resolveRequiredActorIdFromRequest(req, this.logger, 'wiki.itemVersion.create');
    return serializeBigInt(await this.itemVersionService.create(dto, actorId));
  }

  @Patch(':id')
  async update(@Param('id') id: string, @Body() dto: any, @Req() req: Request) {
    const actorId = resolveRequiredActorIdFromRequest(req, this.logger, 'wiki.itemVersion.update');
    return serializeBigInt(await this.itemVersionService.updateWithSuggestionLogic(id, dto, actorId));
  }
}
