import { Injectable, type PipeTransform } from '@nestjs/common';
import type { ZodType } from 'zod';

/**
 * Validates and parses a body, query or param with a Zod schema.
 * Failures throw a ZodError, which the global filter turns into a 400 VALIDATION_ERROR.
 *
 * @example
 * create(@Body(new ZodValidationPipe(createPatientSchema)) body: CreatePatientInput) {}
 */
@Injectable()
export class ZodValidationPipe<T> implements PipeTransform<unknown, T> {
  constructor(private readonly schema: ZodType<T>) {}

  transform(value: unknown): T {
    return this.schema.parse(value);
  }
}
