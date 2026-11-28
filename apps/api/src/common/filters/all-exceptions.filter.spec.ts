import { BadRequestException, HttpStatus, ServiceUnavailableException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { ConflictError, NotFoundError } from '../errors/domain-errors.js';
import { mapException } from './all-exceptions.filter.js';

describe('mapException', () => {
  it('maps NotFoundError to 404', () => {
    const { status, body } = mapException(new NotFoundError('Patient'));
    expect(status).toBe(HttpStatus.NOT_FOUND);
    expect(body.error).toEqual({ code: 'NOT_FOUND', message: 'Patient not found' });
  });

  it('maps ConflictError to 409 with details', () => {
    const { status, body } = mapException(new ConflictError('Duplicate MRN', { field: 'mrn' }));
    expect(status).toBe(409);
    expect(body.error.details).toEqual({ field: 'mrn' });
  });

  it('maps a Zod error to 400 with field details', () => {
    const result = z.object({ name: z.string() }).safeParse({});
    const { status, body } = mapException(result.error);
    expect(status).toBe(400);
    expect(body.error.code).toBe('VALIDATION_ERROR');
    expect(body.error.details).toEqual([{ path: 'name', message: expect.any(String) }]);
  });

  it('maps Nest HTTP exceptions', () => {
    const { status, body } = mapException(new BadRequestException('Bad input'));
    expect(status).toBe(400);
    expect(body.error).toEqual({ code: 'VALIDATION_ERROR', message: 'Bad input' });
    expect(mapException(new ServiceUnavailableException()).body.error.code).toBe(
      'SERVICE_UNAVAILABLE',
    );
  });

  it('hides unknown errors behind a generic 500', () => {
    const { status, body } = mapException(new Error('connection string postgres://secret'));
    expect(status).toBe(500);
    expect(JSON.stringify(body)).not.toContain('secret');
    expect(body.error.code).toBe('INTERNAL_ERROR');
  });
});
