import { CreateCollectionDto } from '@collexionis/lib/dtos';
import { Body, Controller, Get, HttpCode, HttpStatus, Logger, Param, Patch, Post, Query, Req } from '@nestjs/common';
import { Request } from 'express';
import { resolveOptionalActorIdFromRequest, resolveRequiredActorIdFromRequest } from '../common/auth-context.util';
import { serializeBigInt } from '../common/bigint-serializer';
import { CollectionService } from './collection.service';

@Controller('wiki/collections')
export class CollectionController {
  private readonly logger = new Logger(CollectionController.name);

  constructor(private readonly collectionService: CollectionService) {}

  @Get('search')
  async searchCollections(@Query('q') query: string) {
    return serializeBigInt(await this.collectionService.searchWithSimilarity(query));
  }

  @Get(':id')
  async findById(@Param('id') id: string, @Req() req: Request) {
    const actorId = resolveOptionalActorIdFromRequest(req, this.logger, 'wiki.collection.findById');
    return serializeBigInt(await this.collectionService.findByIdWithInventory(id, actorId));
  }

  @Get(':collectionId/items')
  async getCollectionItems(@Param('collectionId') collectionId: string, @Req() req: Request) {
    const actorId = resolveOptionalActorIdFromRequest(req, this.logger, 'wiki.collection.getCollectionItems');
    return serializeBigInt(await this.collectionService.getCollectionItemsWithInventory(collectionId, actorId));
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  async createCollection(@Body() dto: CreateCollectionDto, @Req() req: Request) {
    const actorId = resolveRequiredActorIdFromRequest(req, this.logger, 'wiki.collection.createCollection');
    return serializeBigInt(await this.collectionService.create(dto, actorId));
  }

  @Patch(':id')
  async updateCollection(@Param('id') id: string, @Body() dto: any, @Req() req: Request) {
    const actorId = resolveRequiredActorIdFromRequest(req, this.logger, 'wiki.collection.updateCollection');
    return serializeBigInt(await this.collectionService.updateWithSuggestionLogic(id, dto, actorId));
  }

  @Patch(':id/patch/container-type')
  async patchContainerType(@Param('id') id: string, @Body() dto: { containerType?: string | null }, @Req() req: Request) {
    const actorId = resolveRequiredActorIdFromRequest(req, this.logger, 'wiki.collection.patchContainerType');
    return serializeBigInt(await this.collectionService.patchContainerTypeAndMaterialize(id, dto?.containerType, actorId));
  }

  @Patch(':id/patch/total-items')
  async patchTotalItems(@Param('id') id: string, @Body() dto: { totalItems: number }, @Req() req: Request) {
    const actorId = resolveRequiredActorIdFromRequest(req, this.logger, 'wiki.collection.patchTotalItems');
    return serializeBigInt(await this.collectionService.patchTotalItemsAndMaterialize(id, dto?.totalItems, actorId));
  }

  @Patch(':id/patch/numbering-type')
  async patchNumberingType(@Param('id') id: string, @Body() dto: { numberingType?: string | null }, @Req() req: Request) {
    resolveRequiredActorIdFromRequest(req, this.logger, 'wiki.collection.patchNumberingType');
    return serializeBigInt(await this.collectionService.patchNumberingTypeAndMaterialize(id, dto?.numberingType));
  }
}
