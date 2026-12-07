import { PipeTransform } from '@nestjs/common';
import type { ZodType } from 'zod';

/** Validates and transforms input with a shared contract schema. */
export class ZodPipe<T> implements PipeTransform {
  constructor(private readonly schema: ZodType<T>) {}
  transform(value: unknown): T {
    return this.schema.parse(value ?? {});
  }
}
