import { Body, Controller, Get, HttpCode, HttpStatus, Logger, Post, Query, Req } from '@nestjs/common';
import { Request } from 'express';
import { resolveRequiredActorIdFromRequest } from '../common/auth-context.util';
import { PublisherService } from './publisher.service';

@Controller('wiki/publishers')
export class PublisherController {
  private readonly logger = new Logger(PublisherController.name);

  constructor(private readonly publisherService: PublisherService) {}

  @Get()
  async getPublishers() {
    return this.publisherService.findAll();
  }

  @Get('search')
  async search(@Query('q') query: string) {
    return this.publisherService.search(query);
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  async create(@Body() body: any, @Req() req: Request) {
    const actorId = resolveRequiredActorIdFromRequest(req, this.logger, 'wiki.publisher.create');
    return this.publisherService.create(body, actorId);
  }
}
