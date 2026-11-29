import { describe, expect, it } from 'vitest';
import { dispense, initialClinic, markPaid, orderLab, registerPatient, reportLab, receiveLab } from './model';

describe('shared clinic record', () => {
  it('puts a new registration on the doctor queue and opens a bill', () => {
    const next = registerPatient(initialClinic(), {
      name: 'Grace Akinyi',
      dob: '1994-03-01',
      sex: 'F',
      phone: '0700 000 000',
      insurance: true,
      specialty: 'Cardiology',
    });
    expect(next.patients[0]?.name).toBe('Grace Akinyi');
    expect(next.visits[0]?.specialty).toBe('Cardiology');
    expect(next.visits[0]?.status).toBe('waiting');
    expect(next.bills[0]?.source).toBe('Consult');
    expect(next.feed[0]?.surfaces).toEqual(expect.arrayContaining(['doctor', 'billing', 'reception']));
  });

  it('releases a lab result onto the shared feed for the doctor and the patient', () => {
    const start = initialClinic();
    const ordered = orderLab(start, 'p5', 'Malaria RDT', 'Dr. Achieng');
    const lab = ordered.labs[0]!;
    expect(lab.status).toBe('unreceived');
    const received = receiveLab(ordered, lab.id);
    const reported = reportLab(received, lab.id, 'Negative');
    const saved = reported.labs.find((item) => item.id === lab.id);
    expect(saved?.status).toBe('reported');
    expect(saved?.result).toBe('Negative');
    expect(reported.feed[0]?.surfaces).toEqual(expect.arrayContaining(['doctor', 'patient', 'laboratory']));
  });

  it('refuses to dispense when the shelf is empty and lowers stock when it is not', () => {
    const start = initialClinic();
    const aspirin = start.prescriptions.find((item) => item.id === 'r2')!;
    const before = start.medicines.find((item) => item.id === aspirin.medicineId)!.stock;
    const once = dispense(start, 'r2');
    expect(once.medicines.find((item) => item.id === aspirin.medicineId)?.stock).toBe(before - 1);
    expect(once.prescriptions.find((item) => item.id === 'r2')?.status).toBe('dispensed');

    const empty = {
      ...start,
      medicines: start.medicines.map((item) => (item.id === 'm3' ? { ...item, stock: 0 } : item)),
    };
    expect(dispense(empty, 'r2')).toBe(empty);
  });

  it('marks a bill paid for the patient portal', () => {
    const next = markPaid(initialClinic(), 'b2');
    expect(next.bills.find((bill) => bill.id === 'b2')?.status).toBe('paid');
    expect(next.feed[0]?.surfaces).toContain('patient');
  });
});
