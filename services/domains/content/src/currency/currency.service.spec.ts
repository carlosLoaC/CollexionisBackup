import { CurrencyService } from './currency.service';

describe('CurrencyService', () => {
  let service: CurrencyService;

  beforeEach(() => {
    service = new CurrencyService();
  });

  // ─── getDailyRates ────────────────────────────────────────────────────────

  describe('getDailyRates', () => {
    it('returns baseCurrency COP, known rates, and a valid ISO timestamp', () => {
      const result = service.getDailyRates();
      expect(result.baseCurrency).toBe('COP');
      expect(result.rates).toMatchObject({ COP: 1, USD: expect.any(Number), EUR: expect.any(Number) });
      expect(new Date(result.lastSyncedAt).getTime()).not.toBeNaN();
    });
  });

  // ─── convert ─────────────────────────────────────────────────────────────

  describe('convert', () => {
    it('COP → USD forward conversion', () => {
      const result = service.convert(100_000, 'COP', 'USD');
      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.from).toBe('COP');
        expect(result.to).toBe('USD');
        expect(result.converted).toBeCloseTo(25, 0); // 100_000 * 0.00025
        expect(result.amount).toBe(100_000);
      }
    });

    it('USD → COP reverse conversion', () => {
      const result = service.convert(1, 'USD', 'COP');
      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.converted).toBeCloseTo(4000, 0); // 1 / 0.00025
      }
    });

    it('USD → EUR cross-rate via COP base', () => {
      const result = service.convert(1, 'USD', 'EUR');
      expect(result.success).toBe(true);
      if (result.success) {
        // 1 USD → 4000 COP → 4000 * 0.00023 EUR ≈ 0.92 EUR
        expect(result.converted).toBeCloseTo(0.92, 2);
      }
    });

    it('same currency returns identical amount', () => {
      const result = service.convert(500, 'COP', 'COP');
      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.converted).toBe(500);
      }
    });

    it('amount zero converts to zero without error', () => {
      const result = service.convert(0, 'COP', 'USD');
      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.converted).toBe(0);
      }
    });

    it('normalises currency codes to uppercase', () => {
      const lower = service.convert(100_000, 'cop', 'usd');
      const upper = service.convert(100_000, 'COP', 'USD');
      expect(lower.success).toBe(true);
      if (lower.success && upper.success) {
        expect(lower.converted).toBeCloseTo(upper.converted, 10);
      }
    });

    it('uses baseCurrency for empty from/to strings', () => {
      const result = service.convert(100, '', '');
      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.from).toBe('COP');
        expect(result.to).toBe('COP');
        expect(result.converted).toBe(100);
      }
    });

    it('returns failure for unsupported from currency', () => {
      const result = service.convert(100, 'XYZ', 'USD');
      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.message).toMatch(/XYZ/i);
      }
    });

    it('returns failure for unsupported to currency', () => {
      const result = service.convert(100, 'USD', 'XYZ');
      expect(result.success).toBe(false);
    });

    it('result includes lastSyncedAt on success', () => {
      const result = service.convert(1000, 'COP', 'USD');
      expect(result.success).toBe(true);
      if (result.success) {
        expect(new Date(result.lastSyncedAt).getTime()).not.toBeNaN();
      }
    });
  });

  // ─── markSynced ──────────────────────────────────────────────────────────

  describe('markSynced', () => {
    it('updates lastSyncedAt timestamp', async () => {
      const before = service.getDailyRates().lastSyncedAt;
      await new Promise((r) => setTimeout(r, 5));
      service.markSynced();
      const after = service.getDailyRates().lastSyncedAt;
      expect(new Date(after).getTime()).toBeGreaterThanOrEqual(new Date(before).getTime());
    });

    it('replaces rates with valid positive entries', () => {
      service.markSynced({ USD: 0.0003, EUR: 0.00028 });
      const { rates } = service.getDailyRates();
      expect(rates.USD).toBeCloseTo(0.0003, 6);
      expect(rates.EUR).toBeCloseTo(0.00028, 6);
    });

    it('always preserves baseCurrency COP at rate 1', () => {
      service.markSynced({ COP: 99, USD: 0.0003 });
      expect(service.getDailyRates().rates.COP).toBe(1);
    });

    it('silently discards zero rates — leaves rates unchanged', () => {
      const original = { ...service.getDailyRates().rates };
      service.markSynced({ USD: 0, EUR: 0 });
      expect(service.getDailyRates().rates).toEqual(original);
    });

    it('silently discards negative rates', () => {
      const original = { ...service.getDailyRates().rates };
      service.markSynced({ USD: -0.001 });
      expect(service.getDailyRates().rates).toEqual(original);
    });

    it('silently discards NaN and Infinity rates', () => {
      const original = { ...service.getDailyRates().rates };
      service.markSynced({ USD: NaN, EUR: Infinity });
      expect(service.getDailyRates().rates).toEqual(original);
    });

    it('applies only the valid subset when mixed with invalid values', () => {
      service.markSynced({ USD: 0.0004, EUR: -0.001, BRL: 0.0012 });
      const { rates } = service.getDailyRates();
      expect(rates.USD).toBeCloseTo(0.0004, 6);
      expect(rates.BRL).toBeCloseTo(0.0012, 6);
    });

    it('calling with no args only updates lastSyncedAt', () => {
      const originalRates = { ...service.getDailyRates().rates };
      service.markSynced();
      expect(service.getDailyRates().rates).toEqual(originalRates);
    });
  });
});
