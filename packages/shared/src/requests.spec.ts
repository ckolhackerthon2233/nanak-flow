import { describe, expect, it } from 'vitest';
import {
  activateAccountSchema,
  createPrescriptionSchema,
  recordVitalsSchema,
  registerPatientSchema,
} from './requests.js';

const ID = '3f1c2a4e-8b7d-4c6e-9a1f-2b3c4d5e6f70';

describe('registerPatientSchema', () => {
  const base = {
    firstName: ' Asha ',
    lastName: 'Verma',
    dateOfBirth: '1990-04-12',
    sex: 'FEMALE',
    email: 'Asha.Verma@Example.test',
    phone: '',
    address: '',
  };

  it('normalises input and drops empty optional fields', () => {
    const parsed = registerPatientSchema.parse(base);
    expect(parsed.firstName).toBe('Asha');
    expect(parsed.email).toBe('asha.verma@example.test');
    expect(parsed.phone).toBeUndefined();
    expect(parsed.address).toBeUndefined();
    expect(parsed.allergies).toEqual([]);
    expect(parsed.sendInvitation).toBe(true);
  });

  it('rejects an invalid date of birth', () => {
    expect(registerPatientSchema.safeParse({ ...base, dateOfBirth: '12/04/1990' }).success).toBe(
      false,
    );
  });
});

describe('activateAccountSchema', () => {
  const token = 'a'.repeat(43);
  it('requires matching, strong passwords', () => {
    expect(
      activateAccountSchema.safeParse({ token, password: 'short1', confirmPassword: 'short1' })
        .success,
    ).toBe(false);
    expect(
      activateAccountSchema.safeParse({
        token,
        password: 'LongEnough123',
        confirmPassword: 'LongEnough124',
      }).success,
    ).toBe(false);
    expect(
      activateAccountSchema.safeParse({
        token,
        password: 'LongEnough123',
        confirmPassword: 'LongEnough123',
      }).success,
    ).toBe(true);
  });
});

describe('recordVitalsSchema', () => {
  it('needs at least one measurement', () => {
    expect(recordVitalsSchema.safeParse({ encounterId: ID }).success).toBe(false);
    expect(recordVitalsSchema.safeParse({ encounterId: ID, heartRate: 72 }).success).toBe(true);
  });

  it('rejects implausible values', () => {
    expect(recordVitalsSchema.safeParse({ encounterId: ID, oxygenSaturation: 120 }).success).toBe(
      false,
    );
  });
});

describe('createPrescriptionSchema', () => {
  it('needs at least one item', () => {
    expect(createPrescriptionSchema.safeParse({ encounterId: ID, items: [] }).success).toBe(false);
  });
});
