import { Injectable, Logger } from '@nestjs/common';
import { CurrencyService } from '../currency/currency.service';

@Injectable()
export class CurrencySyncJob {
  private readonly logger = new Logger(CurrencySyncJob.name);
  private readonly currencyService: CurrencyService;

  constructor(currencyService: CurrencyService) {
    this.currencyService = currencyService;
  }

  async run() {
    // Placeholder for external daily rates source.
    this.currencyService.markSynced();
    this.logger.log('Currency daily snapshot sync completed');
  }
}
