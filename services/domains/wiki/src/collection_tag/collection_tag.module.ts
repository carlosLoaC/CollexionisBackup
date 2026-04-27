import { Module } from '@nestjs/common';
import { PrismaService } from '../prisma.service';
import { CollectionTagController } from './collection_tag.controller';
import { CollectionTagService } from './collection_tag.services';

@Module({
  controllers: [CollectionTagController],
  providers: [CollectionTagService, PrismaService],
  exports: [CollectionTagService],
})
export class CollectionTagModule {}
