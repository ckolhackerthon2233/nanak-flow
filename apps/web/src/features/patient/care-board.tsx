'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { SPECIALTIES, money } from '@/features/clinic/model';
import { useClinic } from '@/features/clinic/store';
import { Activity, DemoNote, Field, Panel, Pill, Stat, selectClass } from '@/features/clinic/widgets';

export function CareBoard() {
  const clinic = useClinic((state) => state.clinic);
  const bookVisit = useClinic((state) => state.bookVisit);
  const prescribe = useClinic((state) => state.prescribe);
  const markPaid = useClinic((state) => state.markPaid);
  const [patientId, setPatientId] = useState('p1');
  const patient = clinic.patients.find((item) => item.id === patientId) ?? clinic.patients[0];
  const [specialty, setSpecialty] = useState<string>(SPECIALTIES[0].name);
  const [whenLabel, setWhenLabel] = useState('Tomorrow · 09:30');
  const [medicineId, setMedicineId] = useState(clinic.medicines[4]?.id ?? clinic.medicines[0]?.id ?? '');

  if (!patient) return null;

  const visits = clinic.visits.filter((visit) => visit.patientId === patient.id);
  const next = visits.find((visit) => visit.status !== 'done');
  const meds = clinic.prescriptions.filter((rx) => rx.patientId === patient.id);
  const labs = clinic.labs.filter((lab) => lab.patientId === patient.id);
  const bills = clinic.bills.filter((bill) => bill.patientId === patient.id);
  const notes = clinic.notes.filter((note) => note.patientId === patient.id);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Hello, {patient.name.split(' ')[0]}</h1>
          <p className="mt-1 text-sm text-muted-foreground">Your visits, medicines, results, and bills in one place.</p>
        </div>
        <Field label="Viewing record">
          <select className={selectClass} value={patient.id} onChange={(event) => setPatientId(event.target.value)}>
            {clinic.patients.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </select>
        </Field>
      </div>
      <DemoNote />
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Next visit" value={next ? next.whenLabel.split('·')[0]?.trim() ?? 'Soon' : 'None'} hint={next?.specialty ?? 'Book one below'} />
        <Stat label="Medicines" value={meds.length} hint="On your list" tone="success" />
        <Stat label="Results" value={labs.filter((lab) => lab.status === 'reported').length} hint={`${labs.filter((lab) => lab.status !== 'reported').length} still pending`} tone="warning" />
        <Stat label="Open bills" value={bills.filter((bill) => bill.status !== 'paid').length} hint="You can pay here" tone="info" />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Panel id="visits" title="Upcoming visits">
          {visits.length === 0 ? (
            <p className="text-sm text-muted-foreground">No visits yet.</p>
          ) : (
            <ul className="flex flex-col gap-3">
              {visits.map((visit) => (
                <li key={visit.id} className="rounded-xl bg-muted/60 px-3 py-3 text-sm">
                  <span className="font-medium">{visit.clinician}</span>
                  <span className="mt-0.5 block text-muted-foreground">
                    {visit.specialty} · {visit.whenLabel} · {visit.location}
                  </span>
                  <span className="mt-2 block">
                    <Pill tone={visit.status === 'done' ? 'success' : 'info'}>{visit.status}</Pill>
                  </span>
                </li>
              ))}
            </ul>
          )}
          <form
            className="mt-4 grid gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              bookVisit(patient.id, specialty, whenLabel);
            }}
          >
            <Field label="Book a visit">
              <select className={selectClass} value={specialty} onChange={(event) => setSpecialty(event.target.value)}>
                {SPECIALTIES.map((item) => (
                  <option key={item.name}>{item.name}</option>
                ))}
              </select>
            </Field>
            <Input value={whenLabel} onChange={(event) => setWhenLabel(event.target.value)} aria-label="When" />
            <Button type="submit">Book appointment</Button>
          </form>
        </Panel>

        <Panel id="medicines" title="Medicines">
          <ul className="flex flex-col gap-3">
            {meds.length === 0 && <li className="text-sm text-muted-foreground">No medicines yet.</li>}
            {meds.map((rx) => {
              const medicine = clinic.medicines.find((item) => item.id === rx.medicineId);
              return (
                <li key={rx.id} className="flex items-center justify-between gap-2 text-sm">
                  <span>
                    <span className="font-medium">{medicine?.name}</span>
                    <span className="block text-xs text-muted-foreground">{rx.dose}</span>
                  </span>
                  <Pill tone={rx.status === 'dispensed' ? 'success' : 'warning'}>{rx.status}</Pill>
                </li>
              );
            })}
          </ul>
          <form
            className="mt-4 flex flex-wrap items-end gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              prescribe(patient.id, medicineId, 'Patient requested a refill', 'Refill request');
            }}
          >
            <Field label="Ask pharmacy for a refill">
              <select className={selectClass} value={medicineId} onChange={(event) => setMedicineId(event.target.value)}>
                {clinic.medicines.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
              </select>
            </Field>
            <Button type="submit" variant="outline">
              Request
            </Button>
          </form>
        </Panel>

        <Panel id="results" title="Results">
          <ul className="flex flex-col gap-3 text-sm">
            {labs.length === 0 && <li className="text-muted-foreground">No tests ordered.</li>}
            {labs.map((lab) => (
              <li key={lab.id} className="flex items-start justify-between gap-3">
                <span>
                  <span className="font-medium">{lab.tests}</span>
                  <span className="block text-xs text-muted-foreground">{lab.result || 'Waiting on the laboratory.'}</span>
                </span>
                <Pill tone={lab.status === 'reported' ? 'success' : 'warning'}>{lab.status}</Pill>
              </li>
            ))}
          </ul>
        </Panel>

        <Panel id="bills" title="Bills">
          <ul className="flex flex-col gap-3 text-sm">
            {bills.map((bill) => (
              <li key={bill.id} className="flex flex-wrap items-center justify-between gap-2">
                <span>
                  <span className="font-medium">{bill.subject}</span>
                  <span className="block text-xs text-muted-foreground">{money(bill.amount)}</span>
                </span>
                {bill.status === 'paid' ? (
                  <Pill tone="success">Paid</Pill>
                ) : (
                  <Button type="button" size="sm" onClick={() => markPaid(bill.id)}>
                    Pay {money(bill.amount)}
                  </Button>
                )}
              </li>
            ))}
          </ul>
        </Panel>
      </div>

      <Panel id="notes" title="Notes shared with you">
        <ul className="flex flex-col gap-3 text-sm">
          {notes.map((note) => (
            <li key={note.id}>
              <span className="font-medium">
                {note.author} · {note.role}
              </span>
              <span className="mt-0.5 block text-muted-foreground">{note.body}</span>
            </li>
          ))}
        </ul>
      </Panel>
      <Panel id="activity" title="What changed">
        <Activity surface="patient" />
      </Panel>
    </div>
  );
}
