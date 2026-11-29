import { describe, expect, it } from 'vitest';
import { bookingFormSchema, doctorsIn, localInputToIso, minBookingInput } from './booking';

describe('booking helpers', () => {
  it('rounds the earliest slot up to the next hour', () => {
    expect(minBookingInput(new Date(2026, 10, 29, 9, 41))).toBe('2026-11-29T10:00');
    expect(minBookingInput(new Date(2026, 11, 31, 23, 5))).toBe('2027-01-01T00:00');
  });

  it('converts a local input value to an ISO timestamp', () => {
    const iso = localInputToIso('2026-12-01T10:30');
    expect(iso).toMatch(/Z$/);
    expect(new Date(iso).getTime()).toBe(new Date(2026, 11, 1, 10, 30).getTime());
  });

  it('filters doctors by department and returns none without one', () => {
    const doctors = [
      { id: 'a', departmentId: 'd1' },
      { id: 'b', departmentId: 'd2' },
    ];
    expect(doctorsIn(doctors, 'd1')).toEqual([{ id: 'a', departmentId: 'd1' }]);
    expect(doctorsIn(doctors, '')).toEqual([]);
  });

  it('rejects past times and missing choices', () => {
    const result = bookingFormSchema.safeParse({
      departmentId: '',
      doctorId: '',
      preferredAt: '2000-01-01T10:00',
      reason: '',
    });
    expect(result.success).toBe(false);
    const fields = result.error?.issues.map((i) => i.path[0]);
    expect(fields).toEqual(expect.arrayContaining(['departmentId', 'doctorId', 'preferredAt']));
  });

  it('accepts a future request', () => {
    const result = bookingFormSchema.safeParse({
      departmentId: 'd1',
      doctorId: 'a',
      preferredAt: '2999-01-01T10:00',
      reason: 'Follow-up',
    });
    expect(result.success).toBe(true);
  });
});
