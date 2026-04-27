import { Module } from '@nestjs/common';
import { PrismaService } from '../prisma.service';
import { RateLimiterService } from '../rate-limiter.service';
import { PostController } from './post.controller';
import { PostService } from './post.service';

@Module({
  controllers: [PostController],
  providers: [PostService, PrismaService, RateLimiterService],
  exports: [PostService],
})
export class PostModule {}
