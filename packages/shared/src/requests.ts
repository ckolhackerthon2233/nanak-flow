import { z } from 'zod';
import { emailSchema, idSchema } from './schemas.js';

// Request schemas shared by the web forms and the API boundary.
// Enum values mirror apps/api/prisma/schema.prisma.

export const SEXES = ['MALE', 'FEMALE', 'OTHER', 'UNKNOWN'] as const;
export const ALLERGY_SEVERITIES = ['MILD', 'MODERATE', 'SEVERE'] as const;
export const BLOOD_GROUPS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'] as const;
export const APPOINTMENT_STATUSES = [
  'REQUESTED',
  'SCHEDULED',
  'CHECKED_IN',
  'COMPLETED',
  'CANCELLED',
  'NO_SHOW',
] as const;
export const NOTE_TYPES = ['CONSULTATION', 'PROGRESS', 'TREATMENT_PLAN', 'FOLLOW_UP'] as const;
export const NURSING_NOTE_KINDS = ['OBSERVATION', 'CARE_PLAN', 'HANDOVER'] as const;
export const MAR_STATUSES = ['GIVEN', 'HELD', 'REFUSED'] as const;
export const LAB_PRIORITIES = ['ROUTINE', 'URGENT', 'STAT'] as const;
export const LAB_FLAGS = ['NORMAL', 'LOW', 'HIGH', 'CRITICAL'] as const;
export const PAYMENT_METHODS = ['CASH', 'CARD', 'UPI', 'INSURANCE', 'BANK_TRANSFER'] as const;
export const CONSENT_TYPES = ['DATA_SHARING', 'EMAIL_NOTIFICATIONS', 'RESEARCH'] as const;
export const STAFF_ROLE_VALUES = [
  'HOSPITAL_ADMIN',
  'RECEPTIONIST',
  'DOCTOR',
  'NURSE',
  'LAB_TECHNICIAN',
  'PHARMACIST',
  'BILLING_OFFICER',
] as const;

/** Seconds a rotating patient QR token stays valid. */
export const QR_TOKEN_TTL_SECONDS = 30;

/** Empty strings from form inputs become undefined. */
const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((value) => (value ? value : undefined));

const phoneSchema = z
  .string()
  .trim()
  .regex(/^\+?[0-9 ()-]{7,20}$/, 'Enter a valid phone number');

/** Portal account password: at least 10 characters with a letter and a number. */
export const passwordSchema = z
  .string()
  .min(10, 'Use at least 10 characters')
  .max(128)
  .regex(/[A-Za-z]/, 'Include a letter')
  .regex(/[0-9]/, 'Include a number');

export const allergyInputSchema = z.object({
  substance: z.string().trim().min(1, 'Substance is required').max(120),
  reaction: optionalText(240),
  severity: z.enum(ALLERGY_SEVERITIES),
});

export const registerPatientSchema = z.object({
  firstName: z.string().trim().min(1, 'First name is required').max(80),
  lastName: z.string().trim().min(1, 'Last name is required').max(80),
  dateOfBirth: z.iso.date('Use YYYY-MM-DD'),
  sex: z.enum(SEXES),
  phone: z.union([phoneSchema, z.literal('').transform(() => undefined)]).optional(),
  email: emailSchema,
  address: optionalText(240),
  bloodGroup: z.enum(BLOOD_GROUPS).optional(),
  insuranceProvider: optionalText(120),
  insurancePolicyNumber: optionalText(60),
  emergencyContact: z
    .object({
      name: z.string().trim().min(1).max(120),
      relationship: z.string().trim().min(1).max(60),
      phone: phoneSchema,
    })
    .optional(),
  allergies: z.array(allergyInputSchema).max(20).default([]),
  sendInvitation: z.boolean().default(true),
});
export type RegisterPatientInput = z.input<typeof registerPatientSchema>;
export type RegisterPatient = z.output<typeof registerPatientSchema>;

/**
 * Details a patient keys in themselves in the patient portal. Name, date of
 * birth and sex are identity fields that only reception changes.
 */
export const updateMyProfileSchema = z.object({
  phone: phoneSchema,
  address: z.string().trim().min(1, 'Address is required').max(240),
  bloodGroup: z.enum(BLOOD_GROUPS).optional(),
  insuranceProvider: optionalText(120),
  insurancePolicyNumber: optionalText(60),
  emergencyContact: z.object({
    name: z.string().trim().min(1, 'Contact name is required').max(120),
    relationship: z.string().trim().min(1, 'Relationship is required').max(60),
    phone: phoneSchema,
  }),
});
export type UpdateMyProfileInput = z.input<typeof updateMyProfileSchema>;
export type UpdateMyProfile = z.output<typeof updateMyProfileSchema>;

/** What a patient profile needs before the portal shows the check-in QR code. */
export function isProfileComplete(profile: {
  phone?: string | null;
  address?: string | null;
  emergencyContacts?: readonly unknown[] | null;
}): boolean {
  return Boolean(profile.phone?.trim() && profile.address?.trim() && profile.emergencyContacts?.length);
}

export const patientSearchQuerySchema = z.object({
  q: z.string().trim().max(80).optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

export const activateAccountSchema = z
  .object({
    token: z.string().min(20).max(256),
    password: passwordSchema,
    confirmPassword: z.string(),
  })
  .refine((v) => v.password === v.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });
export type ActivateAccountInput = z.input<typeof activateAccountSchema>;

export const scanQrSchema = z.object({ payload: z.string().trim().min(1).max(256) });

export const createAppointmentSchema = z.object({
  patientId: idSchema,
  doctorId: idSchema,
  departmentId: idSchema,
  scheduledAt: z.iso.datetime({ offset: true }),
  durationMin: z.number().int().min(5).max(240).default(15),
  reason: optionalText(240),
});
export type CreateAppointmentInput = z.input<typeof createAppointmentSchema>;

export const appointmentStatusSchema = z.object({ status: z.enum(APPOINTMENT_STATUSES) });

/** Day view for the queue and schedules. `date` is a calendar day (YYYY-MM-DD) in UTC. */
export const appointmentListQuerySchema = z.object({
  date: z.iso.date().optional(),
  doctorId: idSchema.optional(),
  departmentId: idSchema.optional(),
  status: z.enum(APPOINTMENT_STATUSES).optional(),
});

/** A patient asks for a slot with a doctor; reception confirms or moves it. */
export const requestAppointmentSchema = z.object({
  departmentId: idSchema,
  doctorId: idSchema,
  preferredAt: z.iso.datetime({ offset: true }),
  reason: optionalText(240),
});
export type RequestAppointmentInput = z.input<typeof requestAppointmentSchema>;

/** Reception confirms a REQUESTED appointment, optionally moving the slot or doctor. */
export const confirmAppointmentSchema = z.object({
  doctorId: idSchema.optional(),
  scheduledAt: z.iso.datetime({ offset: true }).optional(),
});

export const startEncounterSchema = z.object({
  patientId: idSchema,
  appointmentId: idSchema.optional(),
  type: z.enum(['OUTPATIENT', 'INPATIENT', 'EMERGENCY']).default('OUTPATIENT'),
  chiefComplaint: optionalText(500),
});

export const addDiagnosisSchema = z.object({
  code: z.string().trim().min(3).max(10),
  description: z.string().trim().min(1).max(240),
  isPrimary: z.boolean().default(false),
});

export const addClinicalNoteSchema = z.object({
  type: z.enum(NOTE_TYPES),
  body: z.string().trim().min(1, 'Write the note').max(10000),
});

const VITAL_FIELDS = [
  'temperatureC',
  'heartRate',
  'respiratoryRate',
  'systolicBp',
  'diastolicBp',
  'oxygenSaturation',
  'weightKg',
] as const;

export const recordVitalsSchema = z
  .object({
    encounterId: idSchema,
    temperatureC: z.number().min(30).max(45).optional(),
    heartRate: z.number().int().min(20).max(250).optional(),
    respiratoryRate: z.number().int().min(4).max(80).optional(),
    systolicBp: z.number().int().min(50).max(260).optional(),
    diastolicBp: z.number().int().min(20).max(160).optional(),
    oxygenSaturation: z.number().int().min(50).max(100).optional(),
    weightKg: z.number().min(0.5).max(400).optional(),
  })
  .refine((v) => VITAL_FIELDS.some((k) => v[k] !== undefined), {
    message: 'Record at least one measurement',
  });
export type RecordVitalsInput = z.input<typeof recordVitalsSchema>;

export const nursingNoteSchema = z.object({
  encounterId: idSchema,
  kind: z.enum(NURSING_NOTE_KINDS),
  body: z.string().trim().min(1).max(5000),
});

export const medicationAdministrationSchema = z.object({
  prescriptionItemId: idSchema,
  status: z.enum(MAR_STATUSES),
  note: optionalText(500),
});

export const createLabOrderSchema = z.object({
  encounterId: idSchema,
  labTestId: idSchema,
  priority: z.enum(LAB_PRIORITIES).default('ROUTINE'),
});

export const labResultSchema = z.object({
  value: z.string().trim().min(1).max(120),
  unit: optionalText(30),
  referenceRange: optionalText(60),
  flag: z.enum(LAB_FLAGS),
  comment: optionalText(1000),
});

export const prescriptionItemInputSchema = z.object({
  medicationId: idSchema,
  dose: z.string().trim().min(1).max(60),
  route: z.string().trim().min(1).max(40),
  frequency: z.string().trim().min(1).max(60),
  durationDays: z.number().int().min(1).max(365),
  quantity: z.number().int().min(1).max(1000),
  instructions: optionalText(240),
});

export const createPrescriptionSchema = z.object({
  encounterId: idSchema,
  notes: optionalText(1000),
  items: z.array(prescriptionItemInputSchema).min(1, 'Add at least one medicine').max(20),
});

export const dispenseSchema = z.object({
  items: z
    .array(z.object({ prescriptionItemId: idSchema, quantity: z.number().int().min(1).max(1000) }))
    .min(1),
});

export const updateStockSchema = z.object({
  adjustment: z
    .number()
    .int()
    .min(-10000)
    .max(10000)
    .refine((n) => n !== 0, 'Cannot be zero'),
  reason: z.string().trim().min(1).max(120),
});

export const createInvoiceSchema = z.object({
  patientId: idSchema,
  encounterId: idSchema.optional(),
  items: z
    .array(
      z.object({
        description: z.string().trim().min(1).max(160),
        quantity: z.number().int().min(1).max(1000),
        unitPrice: z.number().min(0).max(10_000_000),
      }),
    )
    .min(1)
    .max(50),
  issue: z.boolean().default(true),
});

export const recordPaymentSchema = z.object({
  amount: z.number().positive().max(10_000_000),
  method: z.enum(PAYMENT_METHODS),
  reference: optionalText(80),
});

export const createStaffSchema = z.object({
  name: z.string().trim().min(1).max(120),
  email: emailSchema,
  role: z.enum(STAFF_ROLE_VALUES),
  departmentId: idSchema.optional(),
  title: optionalText(80),
});

export const updateStaffSchema = z.object({
  isActive: z.boolean().optional(),
  departmentId: idSchema.nullable().optional(),
  title: optionalText(80),
});

export const createDepartmentSchema = z.object({
  name: z.string().trim().min(1).max(80),
  code: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9_-]{2,12}$/, 'Use 2-12 letters, digits, - or _'),
  description: optionalText(240),
});

export const updateConsentSchema = z.object({
  type: z.enum(CONSENT_TYPES),
  granted: z.boolean(),
});

export const auditLogQuerySchema = z.object({
  action: z.string().trim().max(60).optional(),
  limit: z.coerce.number().int().min(1).max(200).default(50),
});
