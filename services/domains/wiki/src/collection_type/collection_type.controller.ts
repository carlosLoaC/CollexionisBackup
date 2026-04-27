import { Body, Controller, Get, HttpCode, HttpStatus, Logger, Post, Query, Req } from '@nestjs/common';
import { Request } from 'express';
import { resolveRequiredActorIdFromRequest } from '../common/auth-context.util';
import { CollectionTypeService } from './collection_type.services';

@Controller('wiki/collection-types')
export class CollectionTypeController {
  private readonly logger = new Logger(CollectionTypeController.name);

  constructor(private readonly collectionTypeService: CollectionTypeService) {}

  @Get()
  async getAll() {
    return this.collectionTypeService.findAll();
  }

  @Get('search')
  async search(@Query('q') query: string) {
    return this.collectionTypeService.search(query);
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  async create(@Body() body: any, @Req() req: Request) {
    const actorId = resolveRequiredActorIdFromRequest(req, this.logger, 'wiki.collectionType.create');
    return this.collectionTypeService.create(body, actorId);
  }
}
