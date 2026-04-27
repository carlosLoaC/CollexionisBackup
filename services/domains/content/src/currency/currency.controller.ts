import { Controller, Get, Query } from '@nestjs/common';
import { ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { IsNumberString, IsOptional, IsString } from 'class-validator';
import { CurrencyService } from './currency.service';

class ConvertQueryDto {
  @IsNumberString()
  amount!: string;

  @IsString()
  from!: string;

  @IsString()
  to!: string;

  @IsOptional()
  @IsString()
  rounding?: string;
}

@ApiTags('Currency')
@Controller('currency')
export class CurrencyController {
  constructor(private readonly currencyService: CurrencyService) {}

  @Get('daily')
  @ApiOperation({ summary: 'Get daily currency rates snapshot' })
  getDaily() {
    return this.currencyService.getDailyRates();
  }

  @Get('convert')
  @ApiOperation({ summary: 'Convert amount between currencies using daily snapshot' })
  @ApiQuery({ name: 'amount', example: '120000' })
  @ApiQuery({ name: 'from', example: 'COP' })
  @ApiQuery({ name: 'to', example: 'USD' })
  convert(@Query() query: ConvertQueryDto) {
    const amount = Number(query.amount);

    if (!Number.isFinite(amount) || amount < 0) {
      return { success: false, message: 'amount must be a non-negative finite number' };
    }

    const result = this.currencyService.convert(amount, query.from, query.to);

    if (!result.success) {
      return result;
    }

    const rawRounding = Number(query.rounding ?? 2);
    const clampedRounding = Number.isFinite(rawRounding)
      ? Math.min(Math.max(0, Math.floor(rawRounding)), 20)
      : 2;
    const rounded = Number(result.converted.toFixed(clampedRounding));

    return {
      ...result,
      converted: rounded,
    };
  }
}
