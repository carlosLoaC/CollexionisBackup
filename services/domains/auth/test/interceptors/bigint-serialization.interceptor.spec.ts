import type { CallHandler, ExecutionContext } from '@nestjs/common';
import { of } from 'rxjs';
import { BigIntSerializationInterceptor } from '../../src/interceptors/bigint-serialization.interceptor';

describe('BigIntSerializationInterceptor', () => {
  it('serializes bigint fields from handler response', (done) => {
    const interceptor = new BigIntSerializationInterceptor();
    const context = {} as ExecutionContext;
    const next = {
      handle: () => of({ id: BigInt(1), nested: { count: BigInt(2) } }),
    } as CallHandler;

    interceptor.intercept(context, next).subscribe((value) => {
      expect(value).toEqual({ id: '1', nested: { count: '2' } });
      done();
    });
  });
});
