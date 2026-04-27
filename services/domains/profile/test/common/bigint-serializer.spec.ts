import { serializeBigInt } from '../../src/common/bigint-serializer';

describe('serializeBigInt', () => {
  it('serializes bigint values recursively', () => {
    const input = {
      id: BigInt(99),
      nested: {
        count: BigInt(7),
        arr: [BigInt(1), { value: BigInt(2) }],
      },
    };

    expect(serializeBigInt(input)).toEqual({
      id: '99',
      nested: {
        count: '7',
        arr: ['1', { value: '2' }],
      },
    });
  });

  it('returns primitive values as-is', () => {
    expect(serializeBigInt(null)).toBeNull();
    expect(serializeBigInt(undefined)).toBeUndefined();
    expect(serializeBigInt('x')).toBe('x');
    expect(serializeBigInt(10)).toBe(10);
    expect(serializeBigInt(true)).toBe(true);
  });
});
