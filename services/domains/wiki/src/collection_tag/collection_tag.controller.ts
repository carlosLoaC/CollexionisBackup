import { Body, Controller, Get, HttpCode, HttpStatus, Logger, Post, Query, Req } from '@nestjs/common';
import { Request } from 'express';
import { resolveRequiredActorIdFromRequest } from '../common/auth-context.util';
import { CollectionTagService } from './collection_tag.services';

@Controller('wiki/collection-tags')
export class CollectionTagController {
  private readonly logger = new Logger(CollectionTagController.name);

  constructor(private readonly collectionTagService: CollectionTagService) {}

  @Get()
  async getAll() {
    return this.collectionTagService.findAll();
  }

  @Get('search')
  async search(@Query('q') query: string, @Query('collectionTypeId') collectionTypeId?: string) {
    return this.collectionTagService.search(query, collectionTypeId);
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  async create(@Body() body: any, @Req() req: Request) {
    const actorId = resolveRequiredActorIdFromRequest(req, this.logger, 'wiki.collectionTag.create');
    return this.collectionTagService.create(body, actorId);
  }
}
