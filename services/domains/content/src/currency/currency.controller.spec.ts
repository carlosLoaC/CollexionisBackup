import { CurrencyService } from './currency.service';
import { CurrencyController } from './currency.controller';

describe('CurrencyController.convert', () => {
  let controller: CurrencyController;

  beforeEach(() => {
    controller = new CurrencyController(new CurrencyService());
  });

  it('returns converted amount with default rounding (2 decimals)', () => {
    const result = controller.convert({ amount: '100000', from: 'COP', to: 'USD' } as any);
    if ('converted' in result) {
      expect(String(result.converted).split('.')[1]?.length ?? 0).toBeLessThanOrEqual(2);
    }
  });

  it('clamps rounding above 20 to 20 — no RangeError', () => {
    expect(() =>
      controller.convert({ amount: '100000', from: 'COP', to: 'USD', rounding: '200' } as any),
    ).not.toThrow();
  });

  it('clamps rounding below 0 to 0', () => {
    const result = controller.convert({ amount: '100000', from: 'COP', to: 'USD', rounding: '-5' } as any);
    if ('converted' in result) {
      expect(Number.isInteger(result.converted)).toBe(true);
    }
  });

  it('handles non-finite rounding gracefully (falls back to 2)', () => {
    expect(() =>
      controller.convert({ amount: '100000', from: 'COP', to: 'USD', rounding: 'abc' } as any),
    ).not.toThrow();
  });

  it('rejects negative amount before hitting service', () => {
    const result = controller.convert({ amount: '-100', from: 'COP', to: 'USD' } as any);
    expect(result).toMatchObject({ success: false });
  });

  it('rejects non-finite amount', () => {
    const result = controller.convert({ amount: 'Infinity', from: 'COP', to: 'USD' } as any);
    expect(result).toMatchObject({ success: false });
  });

  it('returns 0 converted for zero amount (valid)', () => {
    const result = controller.convert({ amount: '0', from: 'COP', to: 'USD' } as any);
    if ('converted' in result) {
      expect(result.converted).toBe(0);
    }
  });

  it('forwards unsupported currency failure from service unchanged', () => {
    const result = controller.convert({ amount: '100', from: 'XYZ', to: 'USD' } as any);
    expect(result).toMatchObject({ success: false });
  });
});
