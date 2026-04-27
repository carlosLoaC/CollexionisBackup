import { InternalServerErrorException } from '@nestjs/common';
import type { ZodType } from 'zod';

export function enforceContract<T>(schema: ZodType<T>, value: unknown, label: string): T {
  const result = schema.safeParse(value);
  if (!result.success) {
    throw new InternalServerErrorException(`Contract validation failed: ${label}`);
  }
  return result.data;
}
