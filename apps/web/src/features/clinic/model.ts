export type WardStatus = 'stable' | 'watch' | 'critical' | 'outpatient';
export type VisitStatus = 'booked' | 'waiting' | 'in-consult' | 'done';
export type LabStatus = 'unreceived' | 'pending' | 'reported';
export type RxStatus = 'pending' | 'in-progress' | 'dispensed';
export type BillStatus = 'paid' | 'ongoing' | 'unpaid';
export type BillSource = 'Medicine' | 'Consult' | 'Lab' | 'Other';
export type Surface =
  | 'reception'
  | 'doctor'
  | 'nursing'
  | 'laboratory'
  | 'pharmacy'
  | 'billing'
  | 'patient'
  | 'admin';

export type Patient = {
  id: string;
  name: string;
  dob: string;
  sex: 'F' | 'M';
  mrn: string;
  phone: string;
  insurance: boolean;
  wardRoom: string | null;
  condition: string;
  wardStatus: WardStatus;
  clinician: string;
};

export type Visit = {
  id: string;
  patientId: string;
  clinician: string;
  specialty: string;
  whenLabel: string;
  kind: string;
  status: VisitStatus;
  location: string;
  complaint: string;
  diagnosis: string;
};

export type LabOrder = {
  id: string;
  code: string;
  patientId: string;
  tests: string;
  status: LabStatus;
  orderedBy: string;
  result: string;
};

export type Prescription = {
  id: string;
  patientId: string;
  medicineId: string;
  dose: string;
  doctor: string;
  status: RxStatus;
};

export type Medicine = {
  id: string;
  name: string;
  stock: number;
  category: string;
  price: number;
};

export type Bill = {
  id: string;
  patientId: string;
  subject: string;
  amount: number;
  status: BillStatus;
  source: BillSource;
};

export type Note = {
  id: string;
  patientId: string;
  author: string;
  role: string;
  body: string;
  at: string;
};

export type FeedItem = {
  id: string;
  text: string;
  at: string;
  surfaces: Surface[];
};

export type Clinic = {
  seq: number;
  patients: Patient[];
  visits: Visit[];
  labs: LabOrder[];
  prescriptions: Prescription[];
  medicines: Medicine[];
  bills: Bill[];
  notes: Note[];
  feed: FeedItem[];
};

export const SPECIALTIES = [
  { name: 'General Medicine', rooms: 'Room 101–104', clinician: 'Dr. Achieng' },
  { name: 'Dental Care', rooms: 'Room 205', clinician: 'Dr. Mwangi' },
  { name: 'Paediatrics', rooms: 'Room 302', clinician: 'Dr. Hassan' },
  { name: 'Cardiology', rooms: 'Room 108', clinician: 'Dr. Wanjiku' },
  { name: 'Orthopaedics', rooms: 'Room 112', clinician: 'Dr. Otieno' },
  { name: 'Ophthalmology', rooms: 'Room 210', clinician: 'Dr. Patel' },
] as const;

export const LAB_TESTS = [
  'Full blood count',
  'Lipid profile',
  'Malaria RDT',
  'Troponin',
  'Urinalysis',
  'Chest X-ray',
] as const;

export const WARD_ROOMS = ['Room 201', 'Room 202', 'Room 203', 'Room 204', 'Room 205', 'Room 206'] as const;

export function specialtyMeta(name: string) {
  return SPECIALTIES.find((item) => item.name === name) ?? SPECIALTIES[0];
}

export function money(amount: number) {
  return `KES ${amount.toLocaleString('en-KE')}`;
}

export function findPatient(clinic: Clinic, id: string) {
  return clinic.patients.find((patient) => patient.id === id);
}

export function waitingIn(clinic: Clinic, specialty: string) {
  return clinic.visits.filter(
    (visit) => visit.specialty === specialty && (visit.status === 'waiting' || visit.status === 'in-consult'),
  ).length;
}

function patchPatient(patients: Patient[], id: string, patch: Partial<Patient>) {
  return patients.map((patient) => (patient.id === id ? { ...patient, ...patch } : patient));
}

function withFeed(clinic: Clinic, seq: number, text: string, surfaces: Surface[], patch: Partial<Clinic>): Clinic {
  return {
    ...clinic,
    ...patch,
    seq,
    feed: [{ id: `f${seq}`, text, at: 'Just now', surfaces }, ...clinic.feed].slice(0, 30),
  };
}

export function registerPatient(
  clinic: Clinic,
  input: { name: string; dob: string; sex: 'F' | 'M'; phone: string; insurance: boolean; specialty: string },
): Clinic {
  const seq = clinic.seq + 1;
  const spec = specialtyMeta(input.specialty);
  const patient: Patient = {
    id: `p${seq}`,
    name: input.name.trim(),
    dob: input.dob,
    sex: input.sex,
    mrn: `NF-${2000 + seq}`,
    phone: input.phone.trim(),
    insurance: input.insurance,
    wardRoom: null,
    condition: 'Newly registered',
    wardStatus: 'outpatient',
    clinician: spec.clinician,
  };
  const visit: Visit = {
    id: `v${seq}`,
    patientId: patient.id,
    clinician: spec.clinician,
    specialty: spec.name,
    whenLabel: 'Today · just arrived',
    kind: 'In-person visit',
    status: 'waiting',
    location: spec.rooms,
    complaint: 'Walk-in',
    diagnosis: '',
  };
  const bill: Bill = {
    id: `b${seq}`,
    patientId: patient.id,
    subject: `${spec.name} consultation`,
    amount: input.insurance ? 500 : 2500,
    status: 'unpaid',
    source: 'Consult',
  };
  return withFeed(
    clinic,
    seq,
    `${patient.name} checked in for ${spec.name}. Ticket ${patient.mrn}.`,
    ['reception', 'doctor', 'billing', 'patient', 'admin'],
    {
      patients: [patient, ...clinic.patients],
      visits: [visit, ...clinic.visits],
      bills: [bill, ...clinic.bills],
    },
  );
}

export function setVisitStatus(clinic: Clinic, visitId: string, status: VisitStatus): Clinic {
  const visit = clinic.visits.find((item) => item.id === visitId);
  if (!visit || visit.status === status) return clinic;
  const patient = findPatient(clinic, visit.patientId);
  const seq = clinic.seq + 1;
  const verb =
    status === 'in-consult' ? 'is in with' : status === 'done' ? 'finished with' : status === 'waiting' ? 'is waiting for' : 'is booked with';
  return withFeed(
    clinic,
    seq,
    `${patient?.name ?? 'A patient'} ${verb} ${visit.clinician}.`,
    ['doctor', 'reception', 'patient', 'admin'],
    { visits: clinic.visits.map((item) => (item.id === visitId ? { ...item, status } : item)) },
  );
}

export function saveDiagnosis(clinic: Clinic, visitId: string, diagnosis: string, note: string): Clinic {
  const visit = clinic.visits.find((item) => item.id === visitId);
  if (!visit) return clinic;
  const text = diagnosis.trim();
  const seq = clinic.seq + 1;
  const patient = findPatient(clinic, visit.patientId);
  const entry: Note = {
    id: `n${seq}`,
    patientId: visit.patientId,
    author: visit.clinician,
    role: 'Doctor',
    body: note.trim() || `Assessment: ${text || 'reviewed'}`,
    at: 'Just now',
  };
  return withFeed(
    clinic,
    seq,
    `${visit.clinician} updated the chart for ${patient?.name ?? 'a patient'}.`,
    ['doctor', 'patient', 'nursing', 'admin'],
    {
      visits: clinic.visits.map((item) => (item.id === visitId ? { ...item, diagnosis: text } : item)),
      notes: [entry, ...clinic.notes],
    },
  );
}

export function orderLab(clinic: Clinic, patientId: string, tests: string, orderedBy: string): Clinic {
  const patient = findPatient(clinic, patientId);
  if (!patient) return clinic;
  const seq = clinic.seq + 1;
  const lab: LabOrder = {
    id: `l${seq}`,
    code: `LB-${3000 + seq}`,
    patientId,
    tests,
    status: 'unreceived',
    orderedBy,
    result: '',
  };
  const bill: Bill = {
    id: `b${seq}`,
    patientId,
    subject: tests,
    amount: 1800,
    status: 'unpaid',
    source: 'Lab',
  };
  return withFeed(
    clinic,
    seq,
    `${orderedBy} ordered ${tests} for ${patient.name}. The lab has not received the sample yet.`,
    ['doctor', 'laboratory', 'billing', 'patient', 'admin'],
    { labs: [lab, ...clinic.labs], bills: [bill, ...clinic.bills] },
  );
}

export function receiveLab(clinic: Clinic, labId: string): Clinic {
  const lab = clinic.labs.find((item) => item.id === labId);
  if (!lab || lab.status !== 'unreceived') return clinic;
  const patient = findPatient(clinic, lab.patientId);
  const seq = clinic.seq + 1;
  return withFeed(
    clinic,
    seq,
    `Lab received the sample for ${patient?.name ?? 'a patient'} (${lab.tests}).`,
    ['laboratory', 'doctor', 'patient', 'admin'],
    { labs: clinic.labs.map((item) => (item.id === labId ? { ...item, status: 'pending' } : item)) },
  );
}

export function reportLab(clinic: Clinic, labId: string, result: string): Clinic {
  const lab = clinic.labs.find((item) => item.id === labId);
  if (!lab) return clinic;
  const patient = findPatient(clinic, lab.patientId);
  const seq = clinic.seq + 1;
  const written = result.trim() || 'See attached values. Within expected range.';
  const note: Note = {
    id: `n${seq}`,
    patientId: lab.patientId,
    author: 'Laboratory',
    role: 'Lab',
    body: `${lab.tests}: ${written}`,
    at: 'Just now',
  };
  return withFeed(
    clinic,
    seq,
    `${lab.tests} for ${patient?.name ?? 'a patient'} is reported. ${lab.orderedBy} and the patient can read it.`,
    ['laboratory', 'doctor', 'patient', 'admin'],
    {
      labs: clinic.labs.map((item) => (item.id === labId ? { ...item, status: 'reported', result: written } : item)),
      notes: [note, ...clinic.notes],
    },
  );
}

export function prescribe(clinic: Clinic, patientId: string, medicineId: string, dose: string, doctor: string): Clinic {
  const patient = findPatient(clinic, patientId);
  const medicine = clinic.medicines.find((item) => item.id === medicineId);
  if (!patient || !medicine) return clinic;
  const seq = clinic.seq + 1;
  const rx: Prescription = {
    id: `r${seq}`,
    patientId,
    medicineId,
    dose: dose.trim() || 'As directed',
    doctor,
    status: 'pending',
  };
  const bill: Bill = {
    id: `b${seq}`,
    patientId,
    subject: medicine.name,
    amount: medicine.price,
    status: 'unpaid',
    source: 'Medicine',
  };
  return withFeed(
    clinic,
    seq,
    `${doctor} prescribed ${medicine.name} for ${patient.name}. Pharmacy can dispense it.`,
    ['doctor', 'pharmacy', 'billing', 'patient', 'admin'],
    { prescriptions: [rx, ...clinic.prescriptions], bills: [bill, ...clinic.bills] },
  );
}

export function dispense(clinic: Clinic, prescriptionId: string): Clinic {
  const rx = clinic.prescriptions.find((item) => item.id === prescriptionId);
  if (!rx || rx.status === 'dispensed') return clinic;
  const medicine = clinic.medicines.find((item) => item.id === rx.medicineId);
  const patient = findPatient(clinic, rx.patientId);
  if (!medicine || medicine.stock < 1) return clinic;
  const seq = clinic.seq + 1;
  return withFeed(
    clinic,
    seq,
    `Pharmacy dispensed ${medicine.name} to ${patient?.name ?? 'a patient'}. Stock is now ${medicine.stock - 1}.`,
    ['pharmacy', 'doctor', 'patient', 'billing', 'admin'],
    {
      prescriptions: clinic.prescriptions.map((item) =>
        item.id === prescriptionId ? { ...item, status: 'dispensed' } : item,
      ),
      medicines: clinic.medicines.map((item) =>
        item.id === medicine.id ? { ...item, stock: item.stock - 1 } : item,
      ),
    },
  );
}

export function markPaid(clinic: Clinic, billId: string): Clinic {
  const bill = clinic.bills.find((item) => item.id === billId);
  if (!bill || bill.status === 'paid') return clinic;
  const patient = findPatient(clinic, bill.patientId);
  const seq = clinic.seq + 1;
  return withFeed(
    clinic,
    seq,
    `${patient?.name ?? 'A patient'} paid ${money(bill.amount)} for ${bill.subject}.`,
    ['billing', 'patient', 'reception', 'admin'],
    { bills: clinic.bills.map((item) => (item.id === billId ? { ...item, status: 'paid' } : item)) },
  );
}

export function addVital(clinic: Clinic, patientId: string, body: string, wardStatus: WardStatus): Clinic {
  const patient = findPatient(clinic, patientId);
  if (!patient) return clinic;
  const seq = clinic.seq + 1;
  const note: Note = {
    id: `n${seq}`,
    patientId,
    author: 'Nurse Wairimu',
    role: 'Nurse',
    body: body.trim() || 'Vitals checked.',
    at: 'Just now',
  };
  return withFeed(
    clinic,
    seq,
    `Nursing updated ${patient.name} (${wardStatus}). ${note.body}`,
    ['nursing', 'doctor', 'patient', 'admin'],
    {
      notes: [note, ...clinic.notes],
      patients: patchPatient(clinic.patients, patientId, { wardStatus, condition: note.body }),
    },
  );
}

export function admit(clinic: Clinic, patientId: string, room: string): Clinic {
  const patient = findPatient(clinic, patientId);
  if (!patient) return clinic;
  const seq = clinic.seq + 1;
  return withFeed(
    clinic,
    seq,
    `${patient.name} was admitted to ${room}. The nursing board shows the bed.`,
    ['doctor', 'nursing', 'billing', 'admin'],
    {
      patients: patchPatient(clinic.patients, patientId, {
        wardRoom: room,
        wardStatus: patient.wardStatus === 'outpatient' ? 'watch' : patient.wardStatus,
        condition: patient.condition === 'Newly registered' ? 'Admitted for observation' : patient.condition,
      }),
    },
  );
}

export function bookVisit(clinic: Clinic, patientId: string, specialty: string, whenLabel: string): Clinic {
  const patient = findPatient(clinic, patientId);
  if (!patient) return clinic;
  const spec = specialtyMeta(specialty);
  const seq = clinic.seq + 1;
  const visit: Visit = {
    id: `v${seq}`,
    patientId,
    clinician: spec.clinician,
    specialty: spec.name,
    whenLabel: whenLabel.trim() || 'Tomorrow · 09:00',
    kind: 'In-person visit',
    status: 'booked',
    location: spec.rooms,
    complaint: 'Booked from the patient portal',
    diagnosis: '',
  };
  const bill: Bill = {
    id: `b${seq}`,
    patientId,
    subject: `${spec.name} consultation`,
    amount: patient.insurance ? 500 : 2500,
    status: 'unpaid',
    source: 'Consult',
  };
  return withFeed(
    clinic,
    seq,
    `${patient.name} booked ${spec.name} (${visit.whenLabel}). Reception and ${spec.clinician} can see it.`,
    ['patient', 'reception', 'doctor', 'billing', 'admin'],
    { visits: [visit, ...clinic.visits], bills: [bill, ...clinic.bills] },
  );
}

export function initialClinic(): Clinic {
  const patients: Patient[] = [
    {
      id: 'p1',
      name: 'Amina Otieno',
      dob: '1992-04-12',
      sex: 'F',
      mrn: 'NF-2041',
      phone: '0712 440 118',
      insurance: true,
      wardRoom: 'Room 201',
      condition: 'Day 1 after minor surgery. Pain controlled.',
      wardStatus: 'watch',
      clinician: 'Dr. Achieng',
    },
    {
      id: 'p2',
      name: 'James Kariuki',
      dob: '1978-11-02',
      sex: 'M',
      mrn: 'NF-1884',
      phone: '0722 910 334',
      insurance: false,
      wardRoom: null,
      condition: 'Chest tightness since yesterday',
      wardStatus: 'outpatient',
      clinician: 'Dr. Wanjiku',
    },
    {
      id: 'p3',
      name: 'Lila Hassan',
      dob: '2016-06-20',
      sex: 'F',
      mrn: 'NF-3102',
      phone: '0700 221 908',
      insurance: true,
      wardRoom: null,
      condition: 'Fever and cough, drinking well',
      wardStatus: 'outpatient',
      clinician: 'Dr. Hassan',
    },
    {
      id: 'p4',
      name: 'Omar Njeri',
      dob: '1985-01-09',
      sex: 'M',
      mrn: 'NF-1760',
      phone: '0733 118 640',
      insurance: true,
      wardRoom: 'Room 202',
      condition: 'Blood pressure swinging. Needs review.',
      wardStatus: 'critical',
      clinician: 'Dr. Otieno',
    },
    {
      id: 'p5',
      name: 'Sofia Mwangi',
      dob: '1990-08-30',
      sex: 'F',
      mrn: 'NF-2219',
      phone: '0711 556 203',
      insurance: false,
      wardRoom: 'Room 203',
      condition: 'Resting comfortably after fluids',
      wardStatus: 'stable',
      clinician: 'Dr. Achieng',
    },
    {
      id: 'p6',
      name: 'Brian Patel',
      dob: '2001-02-14',
      sex: 'M',
      mrn: 'NF-2608',
      phone: '0740 882 117',
      insurance: false,
      wardRoom: null,
      condition: 'Blurred vision in the left eye',
      wardStatus: 'outpatient',
      clinician: 'Dr. Patel',
    },
  ];

  return {
    seq: 40,
    patients,
    visits: [
      {
        id: 'v1',
        patientId: 'p1',
        clinician: 'Dr. Achieng',
        specialty: 'General Medicine',
        whenLabel: 'Today · 10:30',
        kind: 'In-person visit',
        status: 'waiting',
        location: 'Room 101–104',
        complaint: 'Wound review after yesterday’s procedure',
        diagnosis: '',
      },
      {
        id: 'v2',
        patientId: 'p2',
        clinician: 'Dr. Wanjiku',
        specialty: 'Cardiology',
        whenLabel: 'Today · 11:15',
        kind: 'In-person visit',
        status: 'booked',
        location: 'Room 108',
        complaint: 'Chest tightness on walking',
        diagnosis: '',
      },
      {
        id: 'v3',
        patientId: 'p3',
        clinician: 'Dr. Hassan',
        specialty: 'Paediatrics',
        whenLabel: 'Today · 09:40',
        kind: 'In-person visit',
        status: 'in-consult',
        location: 'Room 302',
        complaint: 'Fever for two days',
        diagnosis: 'Viral upper respiratory infection',
      },
      {
        id: 'v4',
        patientId: 'p6',
        clinician: 'Dr. Patel',
        specialty: 'Ophthalmology',
        whenLabel: 'Tomorrow · 14:00',
        kind: 'In-person visit',
        status: 'booked',
        location: 'Room 210',
        complaint: 'Blurred vision',
        diagnosis: '',
      },
    ],
    labs: [
      {
        id: 'l1',
        code: 'LB-2210',
        patientId: 'p2',
        tests: 'Lipid profile',
        status: 'pending',
        orderedBy: 'Dr. Wanjiku',
        result: '',
      },
      {
        id: 'l2',
        code: 'LB-2188',
        patientId: 'p1',
        tests: 'Full blood count',
        status: 'reported',
        orderedBy: 'Dr. Achieng',
        result: 'Hb 11.4 g/dL. White cells normal. Platelets normal.',
      },
      {
        id: 'l3',
        code: 'LB-2214',
        patientId: 'p4',
        tests: 'Troponin',
        status: 'unreceived',
        orderedBy: 'Dr. Otieno',
        result: '',
      },
    ],
    prescriptions: [
      { id: 'r1', patientId: 'p1', medicineId: 'm1', dose: '500 mg three times a day for 5 days', doctor: 'Dr. Achieng', status: 'dispensed' },
      { id: 'r2', patientId: 'p2', medicineId: 'm3', dose: '75 mg once daily', doctor: 'Dr. Wanjiku', status: 'pending' },
      { id: 'r3', patientId: 'p3', medicineId: 'm2', dose: '10 ml every 6 hours', doctor: 'Dr. Hassan', status: 'in-progress' },
    ],
    medicines: [
      { id: 'm1', name: 'Amoxicillin 500 mg', stock: 12, category: 'Antibiotics', price: 850 },
      { id: 'm2', name: 'Paracetamol syrup', stock: 40, category: 'Pain relief', price: 320 },
      { id: 'm3', name: 'Aspirin 75 mg', stock: 8, category: 'Cardiac', price: 240 },
      { id: 'm4', name: 'Omeprazole 20 mg', stock: 6, category: 'Gastric', price: 410 },
      { id: 'm5', name: 'Metformin 500 mg', stock: 22, category: 'Diabetes', price: 560 },
    ],
    bills: [
      { id: 'b1', patientId: 'p1', subject: 'General Medicine consultation', amount: 500, status: 'paid', source: 'Consult' },
      { id: 'b2', patientId: 'p2', subject: 'Cardiology consultation', amount: 4500, status: 'unpaid', source: 'Consult' },
      { id: 'b3', patientId: 'p3', subject: 'Paediatrics consultation', amount: 1800, status: 'ongoing', source: 'Consult' },
      { id: 'b4', patientId: 'p1', subject: 'Full blood count', amount: 1800, status: 'paid', source: 'Lab' },
      { id: 'b5', patientId: 'p2', subject: 'Aspirin 75 mg', amount: 240, status: 'unpaid', source: 'Medicine' },
    ],
    notes: [
      {
        id: 'n1',
        patientId: 'p1',
        author: 'Nurse Wairimu',
        role: 'Nurse',
        body: 'BP 128/76, pulse 82, wound dressing dry.',
        at: '08:40',
      },
      {
        id: 'n2',
        patientId: 'p4',
        author: 'Nurse Wairimu',
        role: 'Nurse',
        body: 'BP 176/102. Doctor called.',
        at: '09:05',
      },
      {
        id: 'n3',
        patientId: 'p3',
        author: 'Dr. Hassan',
        role: 'Doctor',
        body: 'Hydration and paracetamol. Review if fever persists past tonight.',
        at: '09:50',
      },
    ],
    feed: [
      {
        id: 'f1',
        text: 'Omar Njeri in Room 202 is marked critical. Dr. Otieno has an unreceived troponin.',
        at: '09:05',
        surfaces: ['nursing', 'doctor', 'laboratory', 'admin'],
      },
      {
        id: 'f2',
        text: 'Amina Otieno’s full blood count is reported and already on her chart.',
        at: '08:20',
        surfaces: ['laboratory', 'doctor', 'patient', 'admin'],
      },
      {
        id: 'f3',
        text: 'James Kariuki is booked with cardiology at 11:15. His aspirin script is waiting at the pharmacy.',
        at: '08:05',
        surfaces: ['reception', 'doctor', 'pharmacy', 'billing', 'patient', 'admin'],
      },
    ],
  };
}
