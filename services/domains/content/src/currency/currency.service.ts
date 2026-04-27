import { Injectable } from '@nestjs/common';

type CurrencyRates = Record<string, number>;

type ConvertFailure = {
  success: false;
  message: string;
};

type ConvertSuccess = {
  success: true;
  from: string;
  to: string;
  amount: number;
  converted: number;
  rateFromBase: number;
  lastSyncedAt: string;
};

@Injectable()
export class CurrencyService {
  private baseCurrency = 'COP';
  private rates: CurrencyRates = {
    COP: 1,
    USD: 0.00025,
    EUR: 0.00023,
    BRL: 0.0014,
  };
  private lastSyncedAt = new Date().toISOString();

  getDailyRates() {
    return {
      baseCurrency: this.baseCurrency,
      rates: this.rates,
      lastSyncedAt: this.lastSyncedAt,
    };
  }

  convert(amount: number, from: string, to: string): ConvertFailure | ConvertSuccess {
    const fromCode = String(from || this.baseCurrency).toUpperCase();
    const toCode = String(to || this.baseCurrency).toUpperCase();

    const fromRate = this.rates[fromCode];
    const toRate = this.rates[toCode];

    if (!fromRate || !toRate) {
      return {
        success: false,
        message: `Unsupported currency pair ${fromCode} -> ${toCode}`,
      };
    }

    const amountInCop = fromCode === this.baseCurrency ? amount : amount / fromRate;
    const converted = toCode === this.baseCurrency ? amountInCop : amountInCop * toRate;

    return {
      success: true,
      from: fromCode,
      to: toCode,
      amount,
      converted,
      rateFromBase: toRate,
      lastSyncedAt: this.lastSyncedAt,
    };
  }

  markSynced(nextRates?: CurrencyRates) {
    if (nextRates && Object.keys(nextRates).length > 0) {
      const sanitized = Object.fromEntries(
        Object.entries(nextRates).filter(([, v]) => Number.isFinite(v) && v > 0),
      );
      if (Object.keys(sanitized).length > 0) {
        this.rates = { ...sanitized, [this.baseCurrency]: 1 };
      }
    }
    this.lastSyncedAt = new Date().toISOString();
  }
}
