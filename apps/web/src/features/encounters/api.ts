'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api-client';
import type { Tone } from '@/components/dashboard/tone';

export type EncounterStatus = 'PLANNED' | 'CHECKED_IN' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED';
export type EncounterType = 'OUTPATIENT' | 'INPATIENT' | 'EMERGENCY';

type EncounterSummary = {
  id: string;
  type: EncounterType;
  status: EncounterStatus;
  chiefComplaint: string | null;
  startedAt: string;
  endedAt: string | null;
  patientId: string;
  attending: { id: string; name: string } | null;
  department: { id: string; name: string } | null;
};

/** Row returned by `GET /encounters/active` (clinical worklist). */
export type ActiveEncounter = EncounterSummary & {
  patient: {
    id: string;
    mrn: string;
    firstName: string;
    lastName: string;
    dateOfBirth: string;
    sex: string;
  };
};

/** Row returned by `GET /encounters/me` (patient's own visits). */
export type MyEncounter = EncounterSummary & {
  diagnoses: { id: string; code: string | null; description: string; isPrimary: boolean }[];
  clinicalNotes: {
    id: string;
    type: string;
    body: string;
    signedAt: string | null;
    author: { name: string } | null;
  }[];
};

export const ENCOUNTER_STATUS_META: Record<EncounterStatus, { label: string; tone: Tone }> = {
  PLANNED: { label: 'Planned', tone: 'neutral' },
  CHECKED_IN: { label: 'Waiting', tone: 'warning' },
  IN_PROGRESS: { label: 'In consultation', tone: 'info' },
  COMPLETED: { label: 'Completed', tone: 'success' },
  CANCELLED: { label: 'Cancelled', tone: 'danger' },
};

export const encounterKeys = {
  all: ['encounters'] as const,
  active: ['encounters', 'active'] as const,
  mine: ['encounters', 'me'] as const,
};

export function useActiveEncounters() {
  return useQuery({
    queryKey: encounterKeys.active,
    queryFn: () => api.get<ActiveEncounter[]>('/encounters/active'),
    refetchInterval: 60_000,
  });
}

export function useMyEncounters() {
  return useQuery({
    queryKey: encounterKeys.mine,
    queryFn: () => api.get<MyEncounter[]>('/encounters/me'),
  });
}

/** Begin (CHECKED_IN → IN_PROGRESS) or complete an encounter. The API checks who may do it. */
export function useEncounterTransition() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, action }: { id: string; action: 'begin' | 'complete' }) =>
      api.post<unknown>(`/encounters/${id}/${action}`),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: encounterKeys.all });
      void qc.invalidateQueries({ queryKey: ['appointments'] });
    },
  });
}
