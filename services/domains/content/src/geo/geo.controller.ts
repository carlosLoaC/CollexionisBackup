import { Controller, Get, Query } from '@nestjs/common';
import { ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { IsNumberString, IsOptional, IsString, MaxLength } from 'class-validator';
import { CurrencyService } from '../currency/currency.service';
import { LanguageService } from '../language/language.service';
import { GeoService } from './geo.service';

class RegionsQueryDto {
  @IsString()
  @MaxLength(3)
  countryCode!: string;
}

class CitiesQueryDto {
  @IsString()
  @MaxLength(3)
  countryCode!: string;

  @IsString()
  @MaxLength(6)
  stateCode!: string;
}

class PlacesQueryDto {
  @IsOptional()
  @IsString()
  @MaxLength(100)
  city?: string;

  @IsOptional()
  @IsString()
  @MaxLength(3)
  countryCode?: string;

  @IsOptional()
  @IsString()
  @MaxLength(6)
  stateCode?: string;

  @IsOptional()
  @IsString()
  @MaxLength(50)
  type?: string;

  @IsOptional()
  @IsNumberString()
  lat?: string;

  @IsOptional()
  @IsNumberString()
  lng?: string;

  @IsOptional()
  @IsNumberString()
  radiusKm?: string;
}

class MeetupPlacesQueryDto {
  @IsNumberString()
  lat1!: string;

  @IsNumberString()
  lng1!: string;

  @IsNumberString()
  lat2!: string;

  @IsNumberString()
  lng2!: string;

  @IsOptional()
  @IsNumberString()
  radiusKm?: string;
}

class BootstrapQueryDto {
  @IsOptional()
  @IsString()
  @MaxLength(100)
  city?: string;

  @IsOptional()
  @IsString()
  @MaxLength(10)
  language?: string;
}

@ApiTags('Geo')
@Controller('geo')
export class GeoController {
  private readonly geoService: GeoService;
  private readonly languageService: LanguageService;
  private readonly currencyService: CurrencyService;

  constructor(
    geoService: GeoService,
    languageService: LanguageService,
    currencyService: CurrencyService,
  ) {
    this.geoService = geoService;
    this.languageService = languageService;
    this.currencyService = currencyService;
  }

  @Get('countries')
  @ApiOperation({ summary: 'List countries for manual selectors' })
  getCountries() {
    return this.geoService.getCountries();
  }

  @Get('regions')
  @ApiOperation({ summary: 'List regions/states by country code' })
  @ApiQuery({ name: 'countryCode', example: 'CO' })
  getRegions(@Query() query: RegionsQueryDto) {
    return this.geoService.getRegions(query.countryCode);
  }

  @Get('cities')
  @ApiOperation({ summary: 'List cities by country and state code' })
  @ApiQuery({ name: 'countryCode', example: 'CO' })
  @ApiQuery({ name: 'stateCode', example: 'DC' })
  getCities(@Query() query: CitiesQueryDto) {
    return this.geoService.getCities(query.countryCode, query.stateCode);
  }

  @Get('places')
  @ApiOperation({ summary: 'Search real places (POI) with optional geo filters' })
  async getPlaces(@Query() query: PlacesQueryDto) {
    return this.geoService.searchPlacesInternal({
      city: query.city,
      countryCode: query.countryCode,
      stateCode: query.stateCode,
      type: query.type,
      lat: query.lat ? Number(query.lat) : undefined,
      lng: query.lng ? Number(query.lng) : undefined,
      radiusKm: query.radiusKm ? Number(query.radiusKm) : undefined,
    });
  }

  @Get('meetup-places')
  @ApiOperation({ summary: 'Find public places near the midpoint of two participants' })
  @ApiQuery({ name: 'lat1', example: '4.666' })
  @ApiQuery({ name: 'lng1', example: '-74.053' })
  @ApiQuery({ name: 'lat2', example: '4.700' })
  @ApiQuery({ name: 'lng2', example: '-74.070' })
  @ApiQuery({ name: 'radiusKm', required: false, example: '5' })
  async getMeetupPlaces(@Query() query: MeetupPlacesQueryDto) {
    return this.geoService.getMeetupPlaces({
      lat1: Number(query.lat1),
      lng1: Number(query.lng1),
      lat2: Number(query.lat2),
      lng2: Number(query.lng2),
      radiusKm: query.radiusKm ? Number(query.radiusKm) : undefined,
    });
  }

  @Get('bootstrap')
  @ApiOperation({ summary: 'Single payload bootstrap for language, currency and geo data' })
  async getBootstrap(@Query() query: BootstrapQueryDto) {
    const language = query.language || 'es';
    return {
      language: this.languageService.getBootstrapDictionary(language),
      currency: this.currencyService.getDailyRates(),
      geo: await this.geoService.getBootstrap(query.city),
    };
  }
}
