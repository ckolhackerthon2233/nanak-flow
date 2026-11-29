'use client';

import { create } from 'zustand';
import {
  addVital,
  admit,
  bookVisit,
  dispense,
  initialClinic,
  markPaid,
  orderLab,
  prescribe,
  receiveLab,
  registerPatient,
  reportLab,
  saveDiagnosis,
  setVisitStatus,
  type Clinic,
  type VisitStatus,
  type WardStatus,
} from './model';

type ClinicStore = {
  clinic: Clinic;
  register: (input: Parameters<typeof registerPatient>[1]) => void;
  setVisitStatus: (visitId: string, status: VisitStatus) => void;
  saveDiagnosis: (visitId: string, diagnosis: string, note: string) => void;
  orderLab: (patientId: string, tests: string, orderedBy: string) => void;
  receiveLab: (labId: string) => void;
  reportLab: (labId: string, result: string) => void;
  prescribe: (patientId: string, medicineId: string, dose: string, doctor: string) => void;
  dispense: (prescriptionId: string) => void;
  markPaid: (billId: string) => void;
  addVital: (patientId: string, body: string, wardStatus: WardStatus) => void;
  admit: (patientId: string, room: string) => void;
  bookVisit: (patientId: string, specialty: string, whenLabel: string) => void;
};

export const useClinic = create<ClinicStore>()((set) => ({
  clinic: initialClinic(),
  register: (input) => set((state) => ({ clinic: registerPatient(state.clinic, input) })),
  setVisitStatus: (visitId, status) =>
    set((state) => ({ clinic: setVisitStatus(state.clinic, visitId, status) })),
  saveDiagnosis: (visitId, diagnosis, note) =>
    set((state) => ({ clinic: saveDiagnosis(state.clinic, visitId, diagnosis, note) })),
  orderLab: (patientId, tests, orderedBy) =>
    set((state) => ({ clinic: orderLab(state.clinic, patientId, tests, orderedBy) })),
  receiveLab: (labId) => set((state) => ({ clinic: receiveLab(state.clinic, labId) })),
  reportLab: (labId, result) => set((state) => ({ clinic: reportLab(state.clinic, labId, result) })),
  prescribe: (patientId, medicineId, dose, doctor) =>
    set((state) => ({ clinic: prescribe(state.clinic, patientId, medicineId, dose, doctor) })),
  dispense: (prescriptionId) => set((state) => ({ clinic: dispense(state.clinic, prescriptionId) })),
  markPaid: (billId) => set((state) => ({ clinic: markPaid(state.clinic, billId) })),
  addVital: (patientId, body, wardStatus) =>
    set((state) => ({ clinic: addVital(state.clinic, patientId, body, wardStatus) })),
  admit: (patientId, room) => set((state) => ({ clinic: admit(state.clinic, patientId, room) })),
  bookVisit: (patientId, specialty, whenLabel) =>
    set((state) => ({ clinic: bookVisit(state.clinic, patientId, specialty, whenLabel) })),
}));
