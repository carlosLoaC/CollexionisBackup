import { HttpModule } from '@nestjs/axios';
import { DynamicModule, Global, Module } from '@nestjs/common';

import { ResilientHttpInitializer } from './resilient-http.initializer';
import {
  DEFAULT_RESILIENT_HTTP_OPTIONS,
  RESILIENT_HTTP_OPTIONS,
  type ResilientHttpOptions,
} from './resilient-http.options';

/**
 * Drop-in replacement for `@nestjs/axios` `HttpModule` that installs
 * cold-start resilient interceptors on the shared axios instance.
 *
 * Usage in any service `app.module.ts`:
 *
 *   import { ResilientHttpModule } from '@collexionis/lib/nestjs';
 *
 *   @Module({
 *     imports: [
 *       ResilientHttpModule.forRoot(),  // 👈 replaces HttpModule
 *       // ...other modules
 *     ],
 *   })
 *   export class AppModule {}
 *
 * Every existing `HttpService` injection inside the service then gains:
 *  - per-attempt timeout (default 30s),
 *  - automatic retry on network errors / 5xx (idempotent) / 429,
 *  - exponential backoff with jitter (3s → 6s → 12s),
 *  - up to 4 attempts total — enough for a Render free-tier wake (~60–90s).
 *
 * Existing call sites (`this.httpService.post(...)`) require no change.
 *
 * Per-request opt-out:
 *   await this.httpService.post(url, body, { __resilientNoRetry: true } as any);
 */
@Global()
@Module({})
export class ResilientHttpModule {
  static forRoot(options?: ResilientHttpOptions): DynamicModule {
    const merged: ResilientHttpOptions = {
      ...DEFAULT_RESILIENT_HTTP_OPTIONS,
      ...(options ?? {}),
    };
    return {
      module: ResilientHttpModule,
      imports: [
        HttpModule.register({
          timeout: merged.perAttemptTimeoutMs ?? DEFAULT_RESILIENT_HTTP_OPTIONS.perAttemptTimeoutMs,
          maxRedirects: 5,
        }),
      ],
      providers: [
        { provide: RESILIENT_HTTP_OPTIONS, useValue: merged },
        ResilientHttpInitializer,
      ],
      exports: [HttpModule],
    };
  }
}
