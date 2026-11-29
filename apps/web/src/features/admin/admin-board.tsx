'use client';

import { money } from '@/features/clinic/model';
import { useClinic } from '@/features/clinic/store';
import { Activity, DemoNote, Panel, Pill, Stat } from '@/features/clinic/widgets';

const duty = [
  { name: 'Dr. Achieng', desk: 'General medicine' },
  { name: 'Dr. Wanjiku', desk: 'Cardiology' },
  { name: 'Dr. Hassan', desk: 'Paediatrics' },
  { name: 'Nurse Wairimu', desk: 'Ward' },
  { name: 'Lab bench', desk: 'Laboratory' },
  { name: 'Dispensary', desk: 'Pharmacy' },
];

export function AdminBoard() {
  const clinic = useClinic((state) => state.clinic);
  const critical = clinic.patients.filter((patient) => patient.wardStatus === 'critical');
  const unpaid = clinic.bills.filter((bill) => bill.status !== 'paid');
  const openVisits = clinic.visits.filter((visit) => visit.status !== 'done');

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Hospital overview</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          A single view of the clinic the other portals are writing to.
        </p>
      </div>
      <DemoNote />
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Patients" value={clinic.patients.length} hint="On the register" />
        <Stat label="Open visits" value={openVisits.length} hint="Not finished" tone="info" />
        <Stat label="Critical beds" value={critical.length} hint="Nursing flagged" tone="danger" />
        <Stat
          label="Unsettled bills"
          value={money(unpaid.reduce((total, bill) => total + bill.amount, 0))}
          hint={`${unpaid.length} invoices`}
          tone="warning"
        />
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <Panel id="staff" title="Who is on duty">
          <ul className="grid gap-2 sm:grid-cols-2">
            {duty.map((person) => (
              <li key={person.name} className="rounded-xl bg-muted/50 px-3 py-3 text-sm">
                <span className="font-medium">{person.name}</span>
                <span className="block text-xs text-muted-foreground">{person.desk}</span>
              </li>
            ))}
          </ul>
        </Panel>
        <Panel id="attention" title="Needs attention">
          <ul className="flex flex-col gap-2 text-sm">
            {critical.map((patient) => (
              <li key={patient.id} className="flex items-center justify-between gap-2">
                <span>
                  {patient.name}
                  <span className="block text-xs text-muted-foreground">{patient.wardRoom}</span>
                </span>
                <Pill tone="danger">Critical</Pill>
              </li>
            ))}
            {clinic.labs
              .filter((lab) => lab.status === 'unreceived')
              .map((lab) => (
                <li key={lab.id} className="flex items-center justify-between gap-2">
                  <span>{lab.tests}</span>
                  <Pill>Sample not in</Pill>
                </li>
              ))}
            {clinic.medicines
              .filter((item) => item.stock <= 10)
              .map((item) => (
                <li key={item.id} className="flex items-center justify-between gap-2">
                  <span>{item.name}</span>
                  <Pill tone="warning">{item.stock} left</Pill>
                </li>
              ))}
          </ul>
        </Panel>
      </div>
      <Panel id="activity" title="Everything that just happened">
        <Activity surface="admin" />
      </Panel>
    </div>
  );
}
