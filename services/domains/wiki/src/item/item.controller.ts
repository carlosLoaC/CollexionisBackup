import { Body, Controller, Get, HttpCode, HttpStatus, Logger, Param, Patch, Post, Query, Req } from '@nestjs/common';
import { Request } from 'express';
import { resolveRequiredActorIdFromRequest } from '../common/auth-context.util';
import { serializeBigInt } from '../common/bigint-serializer';
import { ItemService } from './item.service';

@Controller('wiki/items')
export class ItemController {
  private readonly logger = new Logger(ItemController.name);

  constructor(private readonly itemService: ItemService) {}

  @Get()
  async findAll(@Query('collectionId') collectionId: string) {
    return serializeBigInt(await this.itemService.findAll(collectionId));
  }

  @Get(':id')
  async findById(@Param('id') id: string) {
    return serializeBigInt(await this.itemService.findById(id));
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  async create(@Body() body: any, @Req() req: Request) {
    const actorId = resolveRequiredActorIdFromRequest(req, this.logger, 'wiki.item.create');
    return serializeBigInt(await this.itemService.create(body, actorId));
  }

  @Patch(':id')
  async update(@Param('id') id: string, @Body() dto: any, @Req() req: Request) {
    const actorId = resolveRequiredActorIdFromRequest(req, this.logger, 'wiki.item.update');
    return serializeBigInt(await this.itemService.updateWithSuggestionLogic(id, dto, actorId));
  }
}
