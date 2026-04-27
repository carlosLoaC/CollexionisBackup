import { InternalServerErrorException } from '@nestjs/common';
import { z } from 'zod';
import { enforceContract } from '../../src/contracts/auth-contract.enforcer';

describe('auth-contract.enforcer', () => {
  it('returns parsed data on valid contract', () => {
    const schema = z.object({ ok: z.boolean() });
    expect(enforceContract(schema, { ok: true }, 'test.label')).toEqual({ ok: true });
  });

  it('throws internal server error on invalid contract', () => {
    const schema = z.object({ ok: z.boolean() });
    expect(() => enforceContract(schema, { ok: 'yes' }, 'test.label')).toThrow(InternalServerErrorException);
  });
});
