'use client';

import type { RequestAppointmentInput, UpdateMyProfileInput } from '@nanak-flow/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api-client';
import type { AppointmentStatus } from '@/features/appointments/api';

/** Row returned by `GET /appointments/me`, newest first. */
export type MyAppointment = {
  id: string;
  scheduledAt: string;
  durationMin: number;
  status: AppointmentStatus;
  reason: string | null;
  doctor: { id: string; name: string };
  department: { id: string; name: string };
};

export type BookingDirectory = {
  departments: { id: string; name: string; code: string }[];
  doctors: { id: string; name: string; title: string | null; departmentId: string }[];
};

export type QrIssue = { payload: string; expiresAt: string; ttlSeconds: number };

/** `GET /patients/me`: the signed-in patient's own record. `complete` unlocks the QR code. */
export type MyProfile = {
  id: string;
  mrn: string;
  firstName: string;
  lastName: string;
  dateOfBirth: string;
  sex: string;
  phone: string | null;
  email: string | null;
  address: string | null;
  bloodGroup: string | null;
  insuranceProvider: string | null;
  insurancePolicyNumber: string | null;
  emergencyContacts: { name: string; relationship: string; phone: string }[];
  complete: boolean;
};

export const patientKeys = {
  profile: ['patients', 'me'] as const,
  appointments: ['appointments', 'me'] as const,
  directory: ['appointments', 'me', 'directory'] as const,
  qr: ['qr', 'me'] as const,
};

export function useMyAppointments() {
  return useQuery({
    queryKey: patientKeys.appointments,
    queryFn: () => api.get<MyAppointment[]>('/appointments/me'),
  });
}

export function useBookingDirectory(enabled: boolean) {
  return useQuery({
    queryKey: patientKeys.directory,
    queryFn: () => api.get<BookingDirectory>('/appointments/me/directory'),
    enabled,
    staleTime: 5 * 60_000,
  });
}

export function useRequestAppointment() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: RequestAppointmentInput) => api.post<unknown>('/appointments/me', input),
    onSuccess: () => void qc.invalidateQueries({ queryKey: patientKeys.appointments }),
  });
}

export function useCancelMyAppointment() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.post<unknown>(`/appointments/me/${id}/cancel`),
    onSuccess: () => void qc.invalidateQueries({ queryKey: patientKeys.appointments }),
  });
}

export function useMyProfile() {
  return useQuery({
    queryKey: patientKeys.profile,
    queryFn: () => api.get<MyProfile>('/patients/me'),
  });
}

export function useUpdateMyProfile() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: UpdateMyProfileInput) => api.patch<MyProfile>('/patients/me', input),
    onSuccess: (profile) => qc.setQueryData(patientKeys.profile, profile),
  });
}

/** Refresh a few seconds before expiry so the code on screen is always valid. */
export const QR_REFRESH_MARGIN_MS = 3_000;

/**
 * Short-lived check-in QR. Each fetch asks the API for a fresh opaque token; the
 * old one expires on its own. Never cached between sessions and paused while the
 * tab is hidden.
 */
export function useMyQr() {
  return useQuery({
    queryKey: patientKeys.qr,
    queryFn: () => api.post<QrIssue>('/qr/me'),
    gcTime: 0,
    staleTime: 0,
    refetchOnWindowFocus: true,
    refetchInterval: (query) => {
      const data = query.state.data;
      if (!data) return false;
      return Math.max(1_000, new Date(data.expiresAt).getTime() - Date.now() - QR_REFRESH_MARGIN_MS);
    },
  });
}
