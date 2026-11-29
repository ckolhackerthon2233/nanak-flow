'use client';

import type { APPOINTMENT_STATUSES } from '@nanak-flow/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api-client';

export type AppointmentStatus = (typeof APPOINTMENT_STATUSES)[number];

/** Row returned by `GET /appointments` (staff day view). */
export type Appointment = {
  id: string;
  scheduledAt: string;
  durationMin: number;
  status: AppointmentStatus;
  reason: string | null;
  checkedInAt: string | null;
  encounterId: string | null;
  patient: { id: string; mrn: string; firstName: string; lastName: string };
  doctor: { id: string; name: string };
  department: { id: string; name: string };
};

export const appointmentKeys = {
  all: ['appointments'] as const,
  day: (date: string, doctorId?: string) => ['appointments', 'day', date, doctorId ?? 'all'] as const,
};

/** Appointments for one calendar day (YYYY-MM-DD), optionally for one doctor. */
export function useDayAppointments(date: string, doctorId?: string, enabled = true) {
  return useQuery({
    queryKey: appointmentKeys.day(date, doctorId),
    queryFn: () => api.get<Appointment[]>('/appointments', { query: { date, doctorId } }),
    enabled,
    refetchInterval: 60_000,
  });
}

/** Reception check-in: SCHEDULED → CHECKED_IN, which opens an encounter on the API side. */
export function useCheckIn() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.post<unknown>(`/appointments/${id}/check-in`),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: appointmentKeys.all });
      void qc.invalidateQueries({ queryKey: ['encounters'] });
    },
  });
}

/** Reception confirms a patient's request as-is (keeps the requested slot and doctor). */
export function useConfirmAppointment() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.post<unknown>(`/appointments/${id}/confirm`, {}),
    onSuccess: () => void qc.invalidateQueries({ queryKey: appointmentKeys.all }),
  });
}

export function useSetAppointmentStatus() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, status }: { id: string; status: AppointmentStatus }) =>
      api.patch<unknown>(`/appointments/${id}/status`, { status }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: appointmentKeys.all }),
  });
}
