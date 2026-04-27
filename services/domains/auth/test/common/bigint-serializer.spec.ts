import { serializeBigInt } from '../../src/common/bigint-serializer';

describe('serializeBigInt', () => {
  it('returns null and undefined as-is', () => {
    expect(serializeBigInt(null)).toBeNull();
    expect(serializeBigInt(undefined)).toBeUndefined();
  });

  it('serializes bigint primitives recursively', () => {
    const value = {
      id: BigInt(12),
      nested: {
        total: BigInt(99),
      },
      list: [BigInt(1), { score: BigInt(2) }],
    };

    const output = serializeBigInt(value);

    expect(output).toEqual({
      id: '12',
      nested: { total: '99' },
      list: ['1', { score: '2' }],
    });
  });

  it('preserves Date objects', () => {
    const now = new Date('2026-04-20T00:00:00.000Z');
    const output = serializeBigInt({ createdAt: now });
    expect(output.createdAt).toBe(now);
  });
});
