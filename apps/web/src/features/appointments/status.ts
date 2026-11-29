import type { Tone } from '../../components/dashboard/tone';
import type { AppointmentStatus } from './api';

export const APPOINTMENT_STATUS_META: Record<AppointmentStatus, { label: string; tone: Tone }> = {
  REQUESTED: { label: 'Requested', tone: 'warning' },
  SCHEDULED: { label: 'Scheduled', tone: 'info' },
  CHECKED_IN: { label: 'Checked in', tone: 'success' },
  COMPLETED: { label: 'Completed', tone: 'neutral' },
  CANCELLED: { label: 'Cancelled', tone: 'danger' },
  NO_SHOW: { label: 'No show', tone: 'danger' },
};

/** Statuses a patient can still cancel themselves. Mirrors the API rule. */
export const SELF_CANCELLABLE: readonly AppointmentStatus[] = ['REQUESTED', 'SCHEDULED'];

/** Number of rows per status, with every status present (0 when absent). */
export function countByStatus<T extends { status: AppointmentStatus }>(
  rows: readonly T[],
): Record<AppointmentStatus, number> {
  const counts: Record<AppointmentStatus, number> = {
    REQUESTED: 0,
    SCHEDULED: 0,
    CHECKED_IN: 0,
    COMPLETED: 0,
    CANCELLED: 0,
    NO_SHOW: 0,
  };
  for (const row of rows) counts[row.status] += 1;
  return counts;
}

/** Waiting (checked in, not yet seen) patients grouped by department, busiest first. */
export function waitingByDepartment<
  T extends { status: AppointmentStatus; department: { id: string; name: string } },
>(rows: readonly T[]): { id: string; name: string; waiting: number; total: number }[] {
  const map = new Map<string, { id: string; name: string; waiting: number; total: number }>();
  for (const row of rows) {
    if (row.status === 'CANCELLED') continue;
    const entry = map.get(row.department.id) ?? { ...row.department, waiting: 0, total: 0 };
    entry.total += 1;
    if (row.status === 'CHECKED_IN') entry.waiting += 1;
    map.set(row.department.id, entry);
  }
  return [...map.values()].sort((a, b) => b.waiting - a.waiting || a.name.localeCompare(b.name));
}
