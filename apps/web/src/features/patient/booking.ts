import { z } from 'zod';

/** Form values: `preferredAt` is the browser's `datetime-local` value (local time, no zone). */
export const bookingFormSchema = z.object({
  departmentId: z.string().min(1, 'Choose a department'),
  doctorId: z.string().min(1, 'Choose a doctor'),
  preferredAt: z
    .string()
    .min(1, 'Choose a date and time')
    .refine((v) => isFutureLocal(v), 'Pick a time in the future'),
  reason: z.string().trim().max(240, 'Keep it under 240 characters'),
});

export type BookingFormValues = z.input<typeof bookingFormSchema>;

function isFutureLocal(value: string, now: Date = new Date()): boolean {
  const date = new Date(value);
  return !Number.isNaN(date.getTime()) && date.getTime() > now.getTime();
}

/** Convert a `datetime-local` value to an ISO timestamp the API accepts. */
export function localInputToIso(value: string): string {
  return new Date(value).toISOString();
}

/** Earliest selectable `datetime-local` value: the next full hour, in local time. */
export function minBookingInput(now: Date = new Date()): string {
  const d = new Date(now);
  d.setMinutes(0, 0, 0);
  d.setHours(d.getHours() + 1);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** Doctors in the selected department. */
export function doctorsIn<T extends { departmentId: string }>(doctors: readonly T[], departmentId: string): T[] {
  return departmentId ? doctors.filter((d) => d.departmentId === departmentId) : [];
}
