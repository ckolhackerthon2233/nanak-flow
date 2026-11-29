'use client';

import type { Role } from '@nanak-flow/shared';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api-client';

export type Me = {
  user: { id: string; name: string; email: string };
  role: Role;
  hospital: { id: string; name: string; code: string } | null;
  patientId: string | null;
  permissions: string[];
};

export const meQueryKey = ['me'] as const;

/** The signed-in user, role and hospital from `GET /me`. Used only to shape the UI. */
export function useMe() {
  return useQuery({
    queryKey: meQueryKey,
    queryFn: () => api.get<Me>('/me'),
    staleTime: 5 * 60_000,
  });
}
