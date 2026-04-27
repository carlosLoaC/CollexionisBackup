import { Module } from '@nestjs/common';
import { CurrencyModule } from '../currency/currency.module';
import { LanguageModule } from '../language/language.module';
import { PrismaService } from '../prisma.service';
import { GeoController } from './geo.controller';
import { GeoService } from './geo.service';

@Module({
  imports: [LanguageModule, CurrencyModule],
  controllers: [GeoController],
  providers: [GeoService, PrismaService],
  exports: [GeoService],
})
export class GeoModule {}
