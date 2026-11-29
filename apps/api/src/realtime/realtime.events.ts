import type { Role } from '@nanak-flow/shared';

/**
 * Server → client events. Payloads carry ids and status only (no PHI):
 * clients refetch details through the REST API, which enforces RBAC.
 */
export const RealtimeEvent = {
  QueueUpdated: 'queue.updated',
  LabResultReady: 'lab.result.ready',
  LabOrderCreated: 'lab.order.created',
  LabCriticalResult: 'lab.result.critical',
  BedStatusChanged: 'bed.status.changed',
  PrescriptionCreated: 'prescription.created',
  PrescriptionDispensed: 'prescription.dispensed',
  PatientRegistered: 'patient.registered',
  DiagnosisAdded: 'diagnosis.added',
  VitalsRecorded: 'vitals.recorded',
  NotificationCreated: 'notification.created',
} as const;
export type RealtimeEvent = (typeof RealtimeEvent)[keyof typeof RealtimeEvent];

/** Room names. Every room is scoped to a hospital so tenants never share events. */
export const rooms = {
  hospital: (hospitalId: string) => `hospital:${hospitalId}`,
  role: (hospitalId: string, role: Role) => `hospital:${hospitalId}:role:${role}`,
  department: (hospitalId: string, departmentId: string) =>
    `hospital:${hospitalId}:department:${departmentId}`,
  ward: (hospitalId: string, wardId: string) => `hospital:${hospitalId}:ward:${wardId}`,
  user: (userId: string) => `user:${userId}`,
};
