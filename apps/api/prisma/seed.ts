import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { hashPassword } from 'better-auth/crypto';
import { PrismaClient, type Sex, type StaffRole } from '../src/generated/prisma/client.js';

/**
 * Demo data for local development only. Every person, phone number, address
 * and email address below is fictional. Never seed real patient information.
 *
 * The seed is idempotent: it removes the demo hospitals and every
 * `@demo.nanakflow.test` user first, then recreates them. Audit logs are
 * append-only and are left untouched.
 */

if (process.env.NODE_ENV === 'production') {
  throw new Error('Refusing to seed demo data when NODE_ENV=production.');
}

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  throw new Error('DATABASE_URL is not set. Copy .env.example to .env first.');
}

// Local-only default, documented in docs/deployment/local-development.md.
const DEMO_PASSWORD = process.env.SEED_DEMO_PASSWORD?.trim() || 'NanakFlow@Demo2026';
if (DEMO_PASSWORD.length < 10) {
  throw new Error('SEED_DEMO_PASSWORD must be at least 10 characters.');
}

const DEMO_DOMAIN = 'demo.nanakflow.test';
const DEMO_HOSPITAL_CODES = ['SUNRISE', 'LOTUS'];

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString }) });

/** A time `days` from today at the given local hour and minute. */
function at(days: number, hour = 9, minute = 0): Date {
  const date = new Date();
  date.setDate(date.getDate() + days);
  date.setHours(hour, minute, 0, 0);
  return date;
}

const email = (local: string) => `${local}@${DEMO_DOMAIN}`;
const phone = (n: number) => `+91 00000 ${String(n).padStart(5, '0')}`;

async function resetDemoData() {
  const hospitals = await prisma.hospital.findMany({
    where: { code: { in: DEMO_HOSPITAL_CODES } },
    select: { id: true },
  });
  const where = { hospitalId: { in: hospitals.map((h) => h.id) } };

  // Children before parents: every clinical relation is ON DELETE RESTRICT.
  await prisma.payment.deleteMany({ where });
  await prisma.invoiceItem.deleteMany({ where });
  await prisma.invoice.deleteMany({ where });
  await prisma.dispense.deleteMany({ where });
  await prisma.prescriptionItem.deleteMany({ where });
  await prisma.prescription.deleteMany({ where });
  await prisma.labResult.deleteMany({ where });
  await prisma.labOrder.deleteMany({ where });
  await prisma.labTest.deleteMany({ where });
  await prisma.medication.deleteMany({ where });
  await prisma.admission.deleteMany({ where });
  await prisma.vitalSign.deleteMany({ where });
  await prisma.diagnosis.deleteMany({ where });
  await prisma.clinicalNote.deleteMany({ where: { ...where, amendsId: { not: null } } });
  await prisma.clinicalNote.deleteMany({ where });
  await prisma.careTeamAssignment.deleteMany({ where });
  await prisma.appointment.deleteMany({ where });
  await prisma.encounter.deleteMany({ where });
  await prisma.allergy.deleteMany({ where });
  await prisma.emergencyContact.deleteMany({ where });
  await prisma.patient.deleteMany({ where });
  await prisma.staffMembership.deleteMany({ where });
  await prisma.bed.deleteMany({ where });
  await prisma.ward.deleteMany({ where });
  await prisma.department.deleteMany({ where });
  await prisma.hospital.deleteMany({ where: { code: { in: DEMO_HOSPITAL_CODES } } });
  // Sessions, accounts and memberships cascade from the user.
  await prisma.user.deleteMany({ where: { email: { endsWith: `@${DEMO_DOMAIN}` } } });
}

async function createLogin(name: string, local: string, passwordHash: string) {
  const user = await prisma.user.create({
    data: { name, email: email(local), emailVerified: true },
  });
  await prisma.account.create({
    data: {
      userId: user.id,
      accountId: user.id,
      providerId: 'credential',
      password: passwordHash,
    },
  });
  return user;
}

async function main() {
  await resetDemoData();
  const passwordHash = await hashPassword(DEMO_PASSWORD);

  // â”€â”€ Hospitals â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  const sunrise = await prisma.hospital.create({
    data: {
      name: 'Sunrise City Hospital',
      code: 'SUNRISE',
      timezone: 'Asia/Kolkata',
      address: '12 Demo Marg, Sector 0, Ludhiana, Punjab (fictional)',
      phone: phone(1),
    },
  });
  const lotus = await prisma.hospital.create({
    data: {
      name: 'Lotus Valley Hospital',
      code: 'LOTUS',
      timezone: 'Asia/Kolkata',
      address: '7 Sample Road, Kochi, Kerala (fictional)',
      phone: phone(2),
    },
  });
  const H = sunrise.id;

  // â”€â”€ Departments, wards and beds â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  const deptData = [
    ['GEN', 'General Medicine'],
    ['CARD', 'Cardiology'],
    ['PED', 'Paediatrics'],
    ['ORTH', 'Orthopaedics'],
    ['EMER', 'Emergency'],
    ['PATH', 'Pathology Lab'],
    ['PHARM', 'Pharmacy'],
    ['ACCT', 'Billing & Accounts'],
  ] as const;
  const dept: Record<string, string> = {};
  for (const [code, name] of deptData) {
    dept[code] = (await prisma.department.create({ data: { hospitalId: H, code, name } })).id;
  }
  const lotusGen = await prisma.department.create({
    data: { hospitalId: lotus.id, code: 'GEN', name: 'General Medicine' },
  });

  const wardData = [
    ['GWA', 'General Ward A', '2', 6],
    ['ICU', 'Intensive Care Unit', '3', 4],
    ['PEDW', 'Paediatric Ward', '4', 4],
  ] as const;
  const ward: Record<string, string> = {};
  const bed: Record<string, string> = {};
  for (const [code, name, floor, count] of wardData) {
    const w = await prisma.ward.create({ data: { hospitalId: H, code, name, floor } });
    ward[code] = w.id;
    for (let i = 1; i <= count; i++) {
      const label = `${code}-${String(i).padStart(2, '0')}`;
      const b = await prisma.bed.create({ data: { hospitalId: H, wardId: w.id, label } });
      bed[label] = b.id;
    }
  }
  await prisma.bed.update({ where: { id: bed['GWA-03']! }, data: { status: 'OCCUPIED' } });
  await prisma.bed.update({ where: { id: bed['ICU-02']! }, data: { status: 'OCCUPIED' } });
  await prisma.bed.update({ where: { id: bed['GWA-05']! }, data: { status: 'CLEANING' } });
  await prisma.bed.update({ where: { id: bed['PEDW-04']! }, data: { status: 'OUT_OF_SERVICE' } });

  // â”€â”€ Staff logins â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  const superAdmin = await createLogin('Aarav Kapoor', 'superadmin', passwordHash);
  await prisma.user.update({ where: { id: superAdmin.id }, data: { platformRole: 'SUPER_ADMIN' } });

  const staff = async (
    name: string,
    local: string,
    role: StaffRole,
    opts: { hospitalId?: string; departmentId?: string; wardIds?: string[]; title?: string } = {},
  ) => {
    const user = await createLogin(name, local, passwordHash);
    await prisma.staffMembership.create({
      data: {
        userId: user.id,
        hospitalId: opts.hospitalId ?? H,
        role,
        departmentId: opts.departmentId ?? null,
        wardIds: opts.wardIds ?? [],
        title: opts.title ?? null,
      },
    });
    return user;
  };

  await staff('Simran Kaur', 'admin', 'HOSPITAL_ADMIN', { title: 'Hospital Administrator' });
  await staff('Pooja Sharma', 'reception', 'RECEPTIONIST', {
    title: 'Front Desk Executive',
  });
  const drMehta = await staff('Dr. Arjun Mehta', 'doctor', 'DOCTOR', {
    departmentId: dept.GEN,
    title: 'Consultant Physician, MD',
  });
  const drGill = await staff('Dr. Harleen Gill', 'doctor2', 'DOCTOR', {
    departmentId: dept.CARD,
    title: 'Consultant Cardiologist, DM',
  });
  const nurse = await staff('Manpreet Sandhu', 'nurse', 'NURSE', {
    wardIds: [ward.GWA!, ward.ICU!],
    title: 'Staff Nurse, BSc Nursing',
  });
  const labTech = await staff('Rohit Verma', 'lab', 'LAB_TECHNICIAN', {
    departmentId: dept.PATH,
    title: 'Senior Lab Technician',
  });
  const pharmacist = await staff('Neha Joshi', 'pharmacist', 'PHARMACIST', {
    departmentId: dept.PHARM,
    title: 'Clinical Pharmacist, B.Pharm',
  });
  const billing = await staff('Vikram Rao', 'billing', 'BILLING_OFFICER', {
    departmentId: dept.ACCT,
    title: 'Billing Officer',
  });
  // Second tenant, for checking that hospitals can't see each other's data.
  await staff('Kavita Nair', 'lotus.admin', 'HOSPITAL_ADMIN', {
    hospitalId: lotus.id,
    title: 'Hospital Administrator',
  });
  const drIyer = await staff('Dr. Suresh Iyer', 'lotus.doctor', 'DOCTOR', {
    hospitalId: lotus.id,
    departmentId: lotusGen.id,
    title: 'Consultant Physician, MD',
  });

  // â”€â”€ Catalogues â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  const labTestData = [
    ['CBC', 'Complete Blood Count', null, 'See report'],
    ['HBA1C', 'Glycated Haemoglobin (HbA1c)', '%', '4.0 - 5.6'],
    ['FBS', 'Fasting Blood Sugar', 'mg/dL', '70 - 99'],
    ['TSH', 'Thyroid Stimulating Hormone', 'mIU/L', '0.4 - 4.0'],
    ['TROPI', 'Troponin I', 'ng/mL', '< 0.04'],
    ['CRP', 'C-Reactive Protein', 'mg/L', '< 5'],
    ['CREAT', 'Serum Creatinine', 'mg/dL', '0.6 - 1.2'],
    ['LIPID', 'Lipid Profile (LDL)', 'mg/dL', '< 100'],
    ['WIDAL', 'Widal Test', null, 'Negative'],
  ] as const;
  const labTest: Record<string, string> = {};
  for (const [code, name, unit, referenceRange] of labTestData) {
    const t = await prisma.labTest.create({
      data: { hospitalId: H, code, name, unit, referenceRange },
    });
    labTest[code] = t.id;
  }

  const medicationData = [
    ['MET500', 'Metformin', 'Tablet', '500 mg', 1200],
    ['AML5', 'Amlodipine', 'Tablet', '5 mg', 800],
    ['PCM650', 'Paracetamol', 'Tablet', '650 mg', 3000],
    ['CEFT1G', 'Ceftriaxone', 'Injection', '1 g', 150],
    ['ASP75', 'Aspirin', 'Tablet', '75 mg', 900],
    ['ATOR40', 'Atorvastatin', 'Tablet', '40 mg', 600],
    ['CLOP75', 'Clopidogrel', 'Tablet', '75 mg', 400],
    ['SALB100', 'Salbutamol', 'Inhaler', '100 mcg/dose', 60],
    ['LEVO50', 'Levothyroxine', 'Tablet', '50 mcg', 500],
    ['PAN40', 'Pantoprazole', 'Tablet', '40 mg', 1000],
    ['ORS', 'Oral Rehydration Salts', 'Sachet', '21.8 g', 700],
    ['AZI500', 'Azithromycin', 'Tablet', '500 mg', 8],
  ] as const;
  const med: Record<string, string> = {};
  for (const [code, name, form, strength, stock] of medicationData) {
    const m = await prisma.medication.create({
      data: { hospitalId: H, code, name, form, strength, stock },
    });
    med[code] = m.id;
  }

  // â”€â”€ Patients â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  type PatientSeed = {
    mrn: string;
    firstName: string;
    lastName: string;
    dob: string;
    sex: Sex;
    bloodGroup: string;
    phoneNo: number;
    address: string;
    login?: string;
    contact: [name: string, relationship: string, phoneNo: number];
    hospitalId?: string;
  };
  const createPatient = async (p: PatientSeed) => {
    const user = p.login
      ? await createLogin(`${p.firstName} ${p.lastName}`, p.login, passwordHash)
      : null;
    const hospitalId = p.hospitalId ?? H;
    const patient = await prisma.patient.create({
      data: {
        hospitalId,
        mrn: p.mrn,
        firstName: p.firstName,
        lastName: p.lastName,
        dateOfBirth: new Date(p.dob),
        sex: p.sex,
        phone: phone(p.phoneNo),
        email: p.login ? email(p.login) : null,
        address: p.address,
        bloodGroup: p.bloodGroup,
        userId: user?.id ?? null,
      },
    });
    await prisma.emergencyContact.create({
      data: {
        hospitalId,
        patientId: patient.id,
        name: p.contact[0],
        relationship: p.contact[1],
        phone: phone(p.contact[2]),
      },
    });
    return patient;
  };

  const gurpreet = await createPatient({
    mrn: 'SUN-000101',
    firstName: 'Gurpreet',
    lastName: 'Singh',
    dob: '1978-04-12',
    sex: 'MALE',
    bloodGroup: 'B+',
    phoneNo: 101,
    address: '45 Model Town (fictional), Ludhiana',
    login: 'patient',
    contact: ['Jaspreet Kaur', 'Spouse', 102],
  });
  const ananya = await createPatient({
    mrn: 'SUN-000102',
    firstName: 'Ananya',
    lastName: 'Das',
    dob: '1992-09-03',
    sex: 'FEMALE',
    bloodGroup: 'O+',
    phoneNo: 103,
    address: '8 Lake View Colony (fictional), Ludhiana',
    login: 'patient2',
    contact: ['Subrata Das', 'Father', 104],
  });
  const rajesh = await createPatient({
    mrn: 'SUN-000103',
    firstName: 'Rajesh',
    lastName: 'Kumar',
    dob: '1956-01-20',
    sex: 'MALE',
    bloodGroup: 'A+',
    phoneNo: 105,
    address: '221 Civil Lines (fictional), Ludhiana',
    contact: ['Sunita Kumar', 'Spouse', 106],
  });
  const meera = await createPatient({
    mrn: 'SUN-000104',
    firstName: 'Meera',
    lastName: 'Pillai',
    dob: '1985-11-30',
    sex: 'FEMALE',
    bloodGroup: 'AB+',
    phoneNo: 107,
    address: '3 Green Park (fictional), Ludhiana',
    contact: ['Ravi Pillai', 'Brother', 108],
  });
  const aditya = await createPatient({
    mrn: 'SUN-000105',
    firstName: 'Aditya',
    lastName: 'Malhotra',
    dob: '2016-06-15',
    sex: 'MALE',
    bloodGroup: 'O-',
    phoneNo: 109,
    address: '19 Rose Avenue (fictional), Ludhiana',
    contact: ['Nisha Malhotra', 'Mother', 110],
  });
  const fatima = await createPatient({
    mrn: 'SUN-000106',
    firstName: 'Fatima',
    lastName: 'Sheikh',
    dob: '1970-03-08',
    sex: 'FEMALE',
    bloodGroup: 'B-',
    phoneNo: 111,
    address: '64 Old City Road (fictional), Ludhiana',
    contact: ['Imran Sheikh', 'Son', 112],
  });
  const harpreet = await createPatient({
    mrn: 'SUN-000107',
    firstName: 'Harpreet',
    lastName: 'Kaur',
    dob: '1964-07-22',
    sex: 'FEMALE',
    bloodGroup: 'A-',
    phoneNo: 113,
    address: '5 Gurdev Nagar (fictional), Ludhiana',
    contact: ['Balwinder Singh', 'Spouse', 114],
  });
  const sanjay = await createPatient({
    mrn: 'SUN-000108',
    firstName: 'Sanjay',
    lastName: 'Patel',
    dob: '1988-02-14',
    sex: 'MALE',
    bloodGroup: 'O+',
    phoneNo: 115,
    address: '77 Station Road (fictional), Ludhiana',
    contact: ['Komal Patel', 'Spouse', 116],
  });
  const joseph = await createPatient({
    hospitalId: lotus.id,
    mrn: 'LOT-000201',
    firstName: 'Joseph',
    lastName: 'Thomas',
    dob: '1975-05-05',
    sex: 'MALE',
    bloodGroup: 'A+',
    phoneNo: 201,
    address: '12 Backwater Lane (fictional), Kochi',
    contact: ['Mary Thomas', 'Spouse', 202],
  });

  await prisma.allergy.createMany({
    data: [
      {
        hospitalId: H,
        patientId: ananya.id,
        substance: 'Penicillin',
        reaction: 'Urticaria and facial swelling',
        severity: 'SEVERE',
      },
      {
        hospitalId: H,
        patientId: aditya.id,
        substance: 'Peanuts',
        reaction: 'Hives, wheeze',
        severity: 'MODERATE',
      },
      {
        hospitalId: H,
        patientId: rajesh.id,
        substance: 'Sulfonamides',
        reaction: 'Skin rash',
        severity: 'MILD',
      },
    ],
  });

  // â”€â”€ Helpers for clinical records â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  let invoiceSeq = 0;
  const invoice = async (opts: {
    patientId: string;
    encounterId?: string;
    status: 'DRAFT' | 'ISSUED' | 'PARTIALLY_PAID' | 'PAID';
    issuedAt?: Date;
    items: [description: string, quantity: number, unitPrice: number][];
    payments?: [
      amount: number,
      method: 'CASH' | 'CARD' | 'UPI' | 'INSURANCE',
      ref: string | null,
      at: Date,
    ][];
  }) => {
    invoiceSeq += 1;
    const total = opts.items.reduce((sum, [, q, p]) => sum + q * p, 0);
    const inv = await prisma.invoice.create({
      data: {
        hospitalId: H,
        patientId: opts.patientId,
        encounterId: opts.encounterId ?? null,
        createdById: billing.id,
        number: `SUN-${new Date().getFullYear()}-${String(invoiceSeq).padStart(4, '0')}`,
        status: opts.status,
        total: total.toFixed(2),
        issuedAt: opts.issuedAt ?? null,
      },
    });
    await prisma.invoiceItem.createMany({
      data: opts.items.map(([description, quantity, unitPrice]) => ({
        hospitalId: H,
        invoiceId: inv.id,
        description,
        quantity,
        unitPrice: unitPrice.toFixed(2),
        amount: (quantity * unitPrice).toFixed(2),
      })),
    });
    for (const [amount, method, reference, receivedAt] of opts.payments ?? []) {
      await prisma.payment.create({
        data: {
          hospitalId: H,
          invoiceId: inv.id,
          receivedById: billing.id,
          amount: amount.toFixed(2),
          method,
          reference,
          receivedAt,
        },
      });
    }
    return inv;
  };

  // â”€â”€ 1. Gurpreet Singh: diabetes and hypertension review (completed OPD) â”€â”€
  const enc1 = await prisma.encounter.create({
    data: {
      hospitalId: H,
      patientId: gurpreet.id,
      departmentId: dept.GEN!,
      attendingId: drMehta.id,
      type: 'OUTPATIENT',
      status: 'COMPLETED',
      chiefComplaint: 'Routine diabetes follow-up; occasional headaches',
      startedAt: at(-14, 10, 0),
      endedAt: at(-14, 10, 30),
    },
  });
  await prisma.appointment.create({
    data: {
      hospitalId: H,
      patientId: gurpreet.id,
      doctorId: drMehta.id,
      departmentId: dept.GEN!,
      scheduledAt: at(-14, 10, 0),
      durationMin: 20,
      status: 'COMPLETED',
      reason: 'Diabetes follow-up',
      encounterId: enc1.id,
    },
  });
  await prisma.appointment.create({
    data: {
      hospitalId: H,
      patientId: gurpreet.id,
      doctorId: drMehta.id,
      departmentId: dept.GEN!,
      scheduledAt: at(7, 11, 0),
      durationMin: 20,
      status: 'SCHEDULED',
      reason: 'Review HbA1c and blood pressure',
    },
  });
  await prisma.vitalSign.create({
    data: {
      hospitalId: H,
      patientId: gurpreet.id,
      encounterId: enc1.id,
      recordedById: nurse.id,
      recordedAt: at(-14, 10, 5),
      temperatureC: '36.8',
      heartRate: 82,
      respiratoryRate: 16,
      systolicBp: 148,
      diastolicBp: 94,
      oxygenSaturation: 98,
      weightKg: '84.5',
    },
  });
  await prisma.diagnosis.createMany({
    data: [
      {
        hospitalId: H,
        encounterId: enc1.id,
        recordedById: drMehta.id,
        code: 'E11.9',
        description: 'Type 2 diabetes mellitus without complications',
        isPrimary: true,
      },
      {
        hospitalId: H,
        encounterId: enc1.id,
        recordedById: drMehta.id,
        code: 'I10',
        description: 'Essential (primary) hypertension',
      },
    ],
  });
  await prisma.clinicalNote.create({
    data: {
      hospitalId: H,
      encounterId: enc1.id,
      authorId: drMehta.id,
      type: 'SOAP',
      body:
        'S: Known T2DM for 6 years on metformin. Reports occasional morning headaches. No chest pain.\n' +
        'O: BP 148/94, HR 82, SpO2 98%. BMI 28.\n' +
        'A: Suboptimal glycaemic control (HbA1c 7.8%). Stage 1 hypertension.\n' +
        'P: Continue metformin 500 mg BD, start amlodipine 5 mg OD. Diet counselling. Review in 3 weeks with home BP log.',
      signedAt: at(-14, 10, 35),
    },
  });
  const order1 = await prisma.labOrder.create({
    data: {
      hospitalId: H,
      patientId: gurpreet.id,
      encounterId: enc1.id,
      labTestId: labTest.HBA1C!,
      orderedById: drMehta.id,
      status: 'VERIFIED',
      orderedAt: at(-14, 10, 20),
      collectedAt: at(-14, 10, 45),
    },
  });
  await prisma.labResult.create({
    data: {
      hospitalId: H,
      labOrderId: order1.id,
      value: '7.8',
      unit: '%',
      referenceRange: '4.0 - 5.6',
      flag: 'HIGH',
      resultedById: labTech.id,
      resultedAt: at(-14, 15, 0),
      verifiedById: labTech.id,
      verifiedAt: at(-14, 16, 0),
    },
  });
  const order1b = await prisma.labOrder.create({
    data: {
      hospitalId: H,
      patientId: gurpreet.id,
      encounterId: enc1.id,
      labTestId: labTest.CREAT!,
      orderedById: drMehta.id,
      status: 'VERIFIED',
      orderedAt: at(-14, 10, 20),
      collectedAt: at(-14, 10, 45),
    },
  });
  await prisma.labResult.create({
    data: {
      hospitalId: H,
      labOrderId: order1b.id,
      value: '0.9',
      unit: 'mg/dL',
      referenceRange: '0.6 - 1.2',
      flag: 'NORMAL',
      resultedById: labTech.id,
      resultedAt: at(-14, 15, 0),
      verifiedById: labTech.id,
      verifiedAt: at(-14, 16, 0),
    },
  });
  const rx1 = await prisma.prescription.create({
    data: {
      hospitalId: H,
      patientId: gurpreet.id,
      encounterId: enc1.id,
      prescriberId: drMehta.id,
      status: 'DISPENSED',
      prescribedAt: at(-14, 10, 30),
      items: {
        create: [
          {
            hospitalId: H,
            medicationId: med.MET500!,
            dose: '500 mg',
            route: 'Oral',
            frequency: 'Twice daily after meals',
            durationDays: 30,
            quantity: 60,
          },
          {
            hospitalId: H,
            medicationId: med.AML5!,
            dose: '5 mg',
            route: 'Oral',
            frequency: 'Once daily in the morning',
            durationDays: 30,
            quantity: 30,
          },
        ],
      },
    },
    include: { items: true },
  });
  for (const item of rx1.items) {
    await prisma.dispense.create({
      data: {
        hospitalId: H,
        prescriptionItemId: item.id,
        dispensedById: pharmacist.id,
        quantity: item.quantity,
        dispensedAt: at(-14, 11, 0),
      },
    });
  }
  await invoice({
    patientId: gurpreet.id,
    encounterId: enc1.id,
    status: 'PAID',
    issuedAt: at(-14, 11, 10),
    items: [
      ['OPD consultation - General Medicine', 1, 500],
      ['HbA1c test', 1, 450],
      ['Serum creatinine test', 1, 200],
      ['Pharmacy - Metformin 500 mg x60', 1, 120],
      ['Pharmacy - Amlodipine 5 mg x30', 1, 90],
    ],
    payments: [[1360, 'UPI', 'UPI-DEMO-000001', at(-14, 11, 15)]],
  });

  // â”€â”€ 2. Ananya Das: inpatient with enteric fever, penicillin allergy â”€â”€â”€â”€â”€â”€
  const enc2 = await prisma.encounter.create({
    data: {
      hospitalId: H,
      patientId: ananya.id,
      departmentId: dept.GEN!,
      attendingId: drMehta.id,
      type: 'INPATIENT',
      status: 'IN_PROGRESS',
      chiefComplaint: 'High-grade fever for 5 days with body ache',
      startedAt: at(-2, 13, 30),
    },
  });
  await prisma.admission.create({
    data: {
      hospitalId: H,
      encounterId: enc2.id,
      wardId: ward.GWA!,
      bedId: bed['GWA-03']!,
      admittedAt: at(-2, 14, 0),
    },
  });
  await prisma.vitalSign.createMany({
    data: [
      [-2, 14, '39.4', 112, 22, 108, 70, 97],
      [-1, 8, '38.6', 102, 20, 112, 72, 98],
      [-1, 20, '38.1', 96, 18, 114, 74, 98],
      [0, 8, '37.4', 88, 16, 118, 76, 99],
    ].map(([d, h, t, hr, rr, sys, dia, spo2]) => ({
      hospitalId: H,
      patientId: ananya.id,
      encounterId: enc2.id,
      recordedById: nurse.id,
      recordedAt: at(d as number, h as number, 0),
      temperatureC: t as string,
      heartRate: hr as number,
      respiratoryRate: rr as number,
      systolicBp: sys as number,
      diastolicBp: dia as number,
      oxygenSaturation: spo2 as number,
      weightKg: '56.0',
    })),
  });
  await prisma.diagnosis.create({
    data: {
      hospitalId: H,
      encounterId: enc2.id,
      recordedById: drMehta.id,
      code: 'A01.0',
      description: 'Typhoid fever (suspected, Widal positive)',
      isPrimary: true,
    },
  });
  await prisma.clinicalNote.createMany({
    data: [
      {
        hospitalId: H,
        encounterId: enc2.id,
        authorId: drMehta.id,
        type: 'ADMISSION',
        body:
          'Admitted with 5 days of fever up to 39.5 C, headache and malaise. Known severe penicillin allergy. ' +
          'Started IV ceftriaxone after documented cephalosporin tolerance in 2023, IV fluids and antipyretics.',
        signedAt: at(-2, 14, 30),
      },
      {
        hospitalId: H,
        encounterId: enc2.id,
        authorId: nurse.id,
        type: 'NURSING',
        body: 'Afebrile since early morning. Tolerating oral fluids. IV cannula site clean.',
        signedAt: at(0, 8, 15),
      },
      {
        hospitalId: H,
        encounterId: enc2.id,
        authorId: drMehta.id,
        type: 'PROGRESS',
        visibility: 'INTERNAL',
        body: 'Day 3 of ceftriaxone. Clinically improving. Plan to switch to oral azithromycin and discharge in 48 h if afebrile.',
        signedAt: at(0, 10, 0),
      },
    ],
  });
  const widal = await prisma.labOrder.create({
    data: {
      hospitalId: H,
      patientId: ananya.id,
      encounterId: enc2.id,
      labTestId: labTest.WIDAL!,
      orderedById: drMehta.id,
      priority: 'URGENT',
      status: 'VERIFIED',
      orderedAt: at(-2, 14, 10),
      collectedAt: at(-2, 14, 40),
    },
  });
  await prisma.labResult.create({
    data: {
      hospitalId: H,
      labOrderId: widal.id,
      value: 'Positive (TO 1:160, TH 1:160)',
      referenceRange: 'Negative',
      flag: 'HIGH',
      resultedById: labTech.id,
      resultedAt: at(-2, 19, 0),
      verifiedById: labTech.id,
      verifiedAt: at(-2, 20, 0),
    },
  });
  await prisma.labOrder.create({
    data: {
      hospitalId: H,
      patientId: ananya.id,
      encounterId: enc2.id,
      labTestId: labTest.CBC!,
      orderedById: drMehta.id,
      status: 'COLLECTED',
      orderedAt: at(0, 9, 0),
      collectedAt: at(0, 9, 30),
    },
  });
  await prisma.labOrder.create({
    data: {
      hospitalId: H,
      patientId: ananya.id,
      encounterId: enc2.id,
      labTestId: labTest.CRP!,
      orderedById: drMehta.id,
      status: 'ORDERED',
      orderedAt: at(0, 9, 0),
    },
  });
  const rx2 = await prisma.prescription.create({
    data: {
      hospitalId: H,
      patientId: ananya.id,
      encounterId: enc2.id,
      prescriberId: drMehta.id,
      status: 'PARTIALLY_DISPENSED',
      notes: 'Severe penicillin allergy. Do not substitute with penicillins.',
      prescribedAt: at(-2, 14, 20),
      items: {
        create: [
          {
            hospitalId: H,
            medicationId: med.CEFT1G!,
            dose: '2 g',
            route: 'IV',
            frequency: 'Once daily',
            durationDays: 7,
            quantity: 14,
          },
          {
            hospitalId: H,
            medicationId: med.PCM650!,
            dose: '650 mg',
            route: 'Oral',
            frequency: 'Every 6 hours if temperature > 38.5 C',
            durationDays: 5,
            quantity: 20,
            instructions: 'Maximum 4 tablets in 24 hours',
          },
        ],
      },
    },
    include: { items: true },
  });
  await prisma.dispense.create({
    data: {
      hospitalId: H,
      prescriptionItemId: rx2.items[0]!.id,
      dispensedById: pharmacist.id,
      quantity: 6,
      dispensedAt: at(-2, 15, 0),
    },
  });
  await prisma.dispense.create({
    data: {
      hospitalId: H,
      prescriptionItemId: rx2.items[1]!.id,
      dispensedById: pharmacist.id,
      quantity: 10,
      dispensedAt: at(-2, 15, 0),
    },
  });
  await invoice({
    patientId: ananya.id,
    encounterId: enc2.id,
    status: 'PARTIALLY_PAID',
    issuedAt: at(-2, 16, 0),
    items: [
      ['General ward bed charges (per day)', 3, 1800],
      ['Widal test', 1, 350],
      ['Ceftriaxone 1 g injection', 6, 65],
      ['Nursing care (per day)', 3, 600],
    ],
    payments: [[5000, 'CASH', null, at(-2, 16, 30)]],
  });

  // â”€â”€ 3. Rajesh Kumar: chest pain via Emergency, now in ICU â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  const enc3 = await prisma.encounter.create({
    data: {
      hospitalId: H,
      patientId: rajesh.id,
      departmentId: dept.CARD!,
      attendingId: drGill.id,
      type: 'EMERGENCY',
      status: 'IN_PROGRESS',
      chiefComplaint: 'Central chest pain radiating to left arm for 1 hour, sweating',
      startedAt: at(-1, 23, 10),
    },
  });
  await prisma.admission.create({
    data: {
      hospitalId: H,
      encounterId: enc3.id,
      wardId: ward.ICU!,
      bedId: bed['ICU-02']!,
      admittedAt: at(0, 0, 30),
    },
  });
  await prisma.vitalSign.createMany({
    data: [
      {
        hospitalId: H,
        patientId: rajesh.id,
        encounterId: enc3.id,
        recordedById: nurse.id,
        recordedAt: at(-1, 23, 15),
        temperatureC: '36.9',
        heartRate: 108,
        respiratoryRate: 22,
        systolicBp: 162,
        diastolicBp: 98,
        oxygenSaturation: 94,
        weightKg: '78.0',
      },
      {
        hospitalId: H,
        patientId: rajesh.id,
        encounterId: enc3.id,
        recordedById: nurse.id,
        recordedAt: at(0, 6, 0),
        temperatureC: '36.7',
        heartRate: 86,
        respiratoryRate: 18,
        systolicBp: 136,
        diastolicBp: 84,
        oxygenSaturation: 97,
      },
    ],
  });
  await prisma.diagnosis.create({
    data: {
      hospitalId: H,
      encounterId: enc3.id,
      recordedById: drGill.id,
      code: 'I21.4',
      description: 'Non-ST elevation myocardial infarction (NSTEMI)',
      isPrimary: true,
    },
  });
  const note3 = await prisma.clinicalNote.create({
    data: {
      hospitalId: H,
      encounterId: enc3.id,
      authorId: drGill.id,
      type: 'EMERGENCY',
      body:
        'ECG: ST depression in V4-V6. Troponin I raised. Loaded with aspirin 300 mg and clopidogrel 300 mg. ' +
        'Started atorvastatin 80 mg. Shifted to ICU for monitoring. Plan coronary angiography.',
      signedAt: at(0, 0, 45),
    },
  });
  await prisma.clinicalNote.create({
    data: {
      hospitalId: H,
      encounterId: enc3.id,
      authorId: drGill.id,
      type: 'EMERGENCY',
      amendsId: note3.id,
      body: 'Amendment: atorvastatin loading dose was 40 mg x2 (80 mg total), not a single 80 mg tablet.',
      signedAt: at(0, 7, 0),
    },
  });
  const trop = await prisma.labOrder.create({
    data: {
      hospitalId: H,
      patientId: rajesh.id,
      encounterId: enc3.id,
      labTestId: labTest.TROPI!,
      orderedById: drGill.id,
      priority: 'STAT',
      status: 'RESULTED',
      orderedAt: at(-1, 23, 20),
      collectedAt: at(-1, 23, 25),
    },
  });
  await prisma.labResult.create({
    data: {
      hospitalId: H,
      labOrderId: trop.id,
      value: '2.35',
      unit: 'ng/mL',
      referenceRange: '< 0.04',
      flag: 'CRITICAL',
      comment: 'Critical value phoned to Dr. Gill at 23:55.',
      resultedById: labTech.id,
      resultedAt: at(-1, 23, 55),
    },
  });
  await prisma.labOrder.create({
    data: {
      hospitalId: H,
      patientId: rajesh.id,
      encounterId: enc3.id,
      labTestId: labTest.LIPID!,
      orderedById: drGill.id,
      status: 'IN_PROGRESS',
      orderedAt: at(0, 6, 30),
      collectedAt: at(0, 7, 0),
    },
  });
  await prisma.prescription.create({
    data: {
      hospitalId: H,
      patientId: rajesh.id,
      encounterId: enc3.id,
      prescriberId: drGill.id,
      status: 'ACTIVE',
      prescribedAt: at(0, 1, 0),
      items: {
        create: [
          ['ASP75', '75 mg', 'Once daily', 30, 30],
          ['CLOP75', '75 mg', 'Once daily', 30, 30],
          ['ATOR40', '40 mg', 'Once daily at night', 30, 30],
          ['PAN40', '40 mg', 'Once daily before breakfast', 30, 30],
        ].map(([code, dose, frequency, durationDays, quantity]) => ({
          hospitalId: H,
          medicationId: med[code as string]!,
          dose: dose as string,
          route: 'Oral',
          frequency: frequency as string,
          durationDays: durationDays as number,
          quantity: quantity as number,
        })),
      },
    },
  });
  await invoice({
    patientId: rajesh.id,
    encounterId: enc3.id,
    status: 'DRAFT',
    items: [
      ['Emergency consultation', 1, 1000],
      ['ICU bed charges (per day)', 1, 6500],
      ['ECG', 1, 300],
      ['Troponin I test', 1, 900],
    ],
  });

  // â”€â”€ 4. Aditya Malhotra (child): asthma exacerbation, completed OPD â”€â”€â”€â”€â”€â”€â”€
  const enc4 = await prisma.encounter.create({
    data: {
      hospitalId: H,
      patientId: aditya.id,
      departmentId: dept.PED!,
      attendingId: drMehta.id,
      type: 'OUTPATIENT',
      status: 'COMPLETED',
      chiefComplaint: 'Wheezing and night-time cough for 3 days',
      startedAt: at(-6, 17, 0),
      endedAt: at(-6, 17, 40),
    },
  });
  await prisma.vitalSign.create({
    data: {
      hospitalId: H,
      patientId: aditya.id,
      encounterId: enc4.id,
      recordedById: nurse.id,
      recordedAt: at(-6, 17, 5),
      temperatureC: '37.2',
      heartRate: 104,
      respiratoryRate: 26,
      oxygenSaturation: 95,
      weightKg: '31.0',
    },
  });
  await prisma.diagnosis.create({
    data: {
      hospitalId: H,
      encounterId: enc4.id,
      recordedById: drMehta.id,
      code: 'J45.21',
      description: 'Mild intermittent asthma with acute exacerbation',
      isPrimary: true,
    },
  });
  await prisma.clinicalNote.create({
    data: {
      hospitalId: H,
      encounterId: enc4.id,
      authorId: drMehta.id,
      type: 'SOAP',
      body:
        'Known peanut allergy. Bilateral expiratory wheeze, no retractions. SpO2 95% on room air, 98% after 2 nebulisations. ' +
        'Discharged on salbutamol MDI with spacer. Inhaler technique taught to mother.',
      signedAt: at(-6, 17, 45),
    },
  });
  const rx4 = await prisma.prescription.create({
    data: {
      hospitalId: H,
      patientId: aditya.id,
      encounterId: enc4.id,
      prescriberId: drMehta.id,
      status: 'DISPENSED',
      prescribedAt: at(-6, 17, 40),
      items: {
        create: {
          hospitalId: H,
          medicationId: med.SALB100!,
          dose: '2 puffs',
          route: 'Inhalation (with spacer)',
          frequency: 'Every 4-6 hours when wheezy',
          durationDays: 14,
          quantity: 1,
        },
      },
    },
    include: { items: true },
  });
  await prisma.dispense.create({
    data: {
      hospitalId: H,
      prescriptionItemId: rx4.items[0]!.id,
      dispensedById: pharmacist.id,
      quantity: 1,
      dispensedAt: at(-6, 18, 0),
    },
  });
  await invoice({
    patientId: aditya.id,
    encounterId: enc4.id,
    status: 'PAID',
    issuedAt: at(-6, 18, 5),
    items: [
      ['OPD consultation - Paediatrics', 1, 600],
      ['Nebulisation', 2, 150],
      ['Salbutamol 100 mcg inhaler', 1, 180],
    ],
    payments: [[1080, 'CARD', 'CARD-DEMO-XXXX4242', at(-6, 18, 10)]],
  });

  // â”€â”€ 5. Fatima Sheikh: hypothyroidism, completed OPD, insurance â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  const enc5 = await prisma.encounter.create({
    data: {
      hospitalId: H,
      patientId: fatima.id,
      departmentId: dept.GEN!,
      attendingId: drMehta.id,
      type: 'OUTPATIENT',
      status: 'COMPLETED',
      chiefComplaint: 'Fatigue, weight gain and cold intolerance for 2 months',
      startedAt: at(-21, 12, 0),
      endedAt: at(-21, 12, 25),
    },
  });
  await prisma.diagnosis.create({
    data: {
      hospitalId: H,
      encounterId: enc5.id,
      recordedById: drMehta.id,
      code: 'E03.9',
      description: 'Hypothyroidism, unspecified',
      isPrimary: true,
    },
  });
  await prisma.clinicalNote.create({
    data: {
      hospitalId: H,
      encounterId: enc5.id,
      authorId: drMehta.id,
      type: 'SOAP',
      body: 'TSH 9.8 mIU/L. Started levothyroxine 50 mcg on an empty stomach. Repeat TSH in 6 weeks.',
      signedAt: at(-20, 9, 0),
    },
  });
  const tsh = await prisma.labOrder.create({
    data: {
      hospitalId: H,
      patientId: fatima.id,
      encounterId: enc5.id,
      labTestId: labTest.TSH!,
      orderedById: drMehta.id,
      status: 'VERIFIED',
      orderedAt: at(-21, 12, 15),
      collectedAt: at(-21, 12, 30),
    },
  });
  await prisma.labResult.create({
    data: {
      hospitalId: H,
      labOrderId: tsh.id,
      value: '9.8',
      unit: 'mIU/L',
      referenceRange: '0.4 - 4.0',
      flag: 'HIGH',
      resultedById: labTech.id,
      resultedAt: at(-20, 8, 0),
      verifiedById: labTech.id,
      verifiedAt: at(-20, 8, 30),
    },
  });
  const rx5 = await prisma.prescription.create({
    data: {
      hospitalId: H,
      patientId: fatima.id,
      encounterId: enc5.id,
      prescriberId: drMehta.id,
      status: 'DISPENSED',
      prescribedAt: at(-20, 9, 0),
      items: {
        create: {
          hospitalId: H,
          medicationId: med.LEVO50!,
          dose: '50 mcg',
          route: 'Oral',
          frequency: 'Once daily, 30 minutes before breakfast',
          durationDays: 42,
          quantity: 42,
        },
      },
    },
    include: { items: true },
  });
  await prisma.dispense.create({
    data: {
      hospitalId: H,
      prescriptionItemId: rx5.items[0]!.id,
      dispensedById: pharmacist.id,
      quantity: 42,
      dispensedAt: at(-20, 10, 0),
    },
  });
  await invoice({
    patientId: fatima.id,
    encounterId: enc5.id,
    status: 'PAID',
    issuedAt: at(-20, 10, 15),
    items: [
      ['OPD consultation - General Medicine', 1, 500],
      ['TSH test', 1, 400],
      ['Levothyroxine 50 mcg x42', 1, 140],
    ],
    payments: [
      [800, 'INSURANCE', 'CLAIM-DEMO-000045', at(-18, 12, 0)],
      [240, 'CASH', null, at(-20, 10, 20)],
    ],
  });

  // â”€â”€ 6-8. Appointments only: upcoming, requested and a no-show â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  await prisma.appointment.createMany({
    data: [
      {
        hospitalId: H,
        patientId: meera.id,
        doctorId: drGill.id,
        departmentId: dept.CARD!,
        scheduledAt: at(1, 10, 30),
        durationMin: 30,
        status: 'SCHEDULED',
        reason: 'Palpitations on exertion',
      },
      {
        hospitalId: H,
        patientId: harpreet.id,
        doctorId: drMehta.id,
        departmentId: dept.GEN!,
        scheduledAt: at(3, 9, 30),
        status: 'REQUESTED',
        reason: 'Bilateral knee pain, difficulty climbing stairs',
      },
      {
        hospitalId: H,
        patientId: sanjay.id,
        doctorId: drMehta.id,
        departmentId: dept.GEN!,
        scheduledAt: at(-5, 16, 0),
        status: 'NO_SHOW',
        reason: 'Recurrent acidity',
      },
      {
        hospitalId: H,
        patientId: ananya.id,
        doctorId: drMehta.id,
        departmentId: dept.GEN!,
        scheduledAt: at(14, 12, 0),
        status: 'SCHEDULED',
        reason: 'Post-discharge follow-up',
      },
      {
        hospitalId: H,
        patientId: fatima.id,
        doctorId: drMehta.id,
        departmentId: dept.GEN!,
        scheduledAt: at(0, 15, 0),
        status: 'CHECKED_IN',
        reason: 'Repeat TSH review',
      },
    ],
  });

  // â”€â”€ Care team: who may see which patient's record â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  await prisma.careTeamAssignment.createMany({
    data: [
      [gurpreet.id, drMehta.id, 'ATTENDING', -14],
      [ananya.id, drMehta.id, 'ATTENDING', -2],
      [ananya.id, nurse.id, 'PRIMARY_NURSE', -2],
      [rajesh.id, drGill.id, 'ATTENDING', -1],
      [rajesh.id, nurse.id, 'PRIMARY_NURSE', 0],
      [aditya.id, drMehta.id, 'ATTENDING', -6],
      [fatima.id, drMehta.id, 'ATTENDING', -21],
      [meera.id, drGill.id, 'CONSULTANT', 0],
    ].map(([patientId, staffId, role, days]) => ({
      hospitalId: H,
      patientId: patientId as string,
      staffId: staffId as string,
      role: role as string,
      startsAt: at(days as number, 0, 0),
    })),
  });

  // â”€â”€ Lotus Valley: one encounter, to check tenant isolation â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  const lotusEnc = await prisma.encounter.create({
    data: {
      hospitalId: lotus.id,
      patientId: joseph.id,
      departmentId: lotusGen.id,
      attendingId: drIyer.id,
      type: 'OUTPATIENT',
      status: 'COMPLETED',
      chiefComplaint: 'Seasonal allergic rhinitis',
      startedAt: at(-3, 11, 0),
      endedAt: at(-3, 11, 20),
    },
  });
  await prisma.careTeamAssignment.create({
    data: {
      hospitalId: lotus.id,
      patientId: joseph.id,
      staffId: drIyer.id,
      role: 'ATTENDING',
      startsAt: at(-3, 0, 0),
    },
  });
  await prisma.clinicalNote.create({
    data: {
      hospitalId: lotus.id,
      encounterId: lotusEnc.id,
      authorId: drIyer.id,
      type: 'SOAP',
      body: 'Sneezing and nasal congestion. Advised saline rinse and cetirizine 10 mg at night for 7 days.',
      signedAt: at(-3, 11, 25),
    },
  });

  console.log(`Seeded demo data for ${sunrise.name} and ${lotus.name}.`);
  console.log(`Demo logins use the domain @${DEMO_DOMAIN} and the SEED_DEMO_PASSWORD value.`);
}

main()
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
