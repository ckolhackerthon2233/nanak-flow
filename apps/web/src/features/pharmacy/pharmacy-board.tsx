'use client';

import { Button } from '@/components/ui/button';
import { findPatient } from '@/features/clinic/model';
import { useClinic } from '@/features/clinic/store';
import { Activity, DemoNote, Panel, Pill, Stat } from '@/features/clinic/widgets';

export function PharmacyBoard() {
  const clinic = useClinic((state) => state.clinic);
  const dispense = useClinic((state) => state.dispense);
  const waiting = clinic.prescriptions.filter((item) => item.status !== 'dispensed');
  const dispensed = clinic.prescriptions.filter((item) => item.status === 'dispensed');
  const low = clinic.medicines.filter((item) => item.stock <= 10);

  return (
    <div className="flex flex-col gap-6">
      <div className="overflow-hidden rounded-2xl bg-card shadow-sm ring-1 ring-foreground/5 md:grid md:grid-cols-[1.4fr_1fr]">
        <div className="p-5 md:p-6">
          <p className="text-xs font-medium tracking-wide text-info uppercase">Pharmacy</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight">Dispensing and stock</h1>
          <p className="mt-2 max-w-xl text-sm text-muted-foreground">
            Prescriptions written on the doctor portal land here. Dispensing updates the patient&apos;s medicines and the shelf count.
          </p>
        </div>
        <img
          src="/home/pharmacy.jpg"
          alt="Orange and white capsules beside an open medicine bottle"
          className="h-40 w-full object-cover md:h-full"
        />
      </div>
      <DemoNote />
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Waiting to dispense" value={waiting.length} hint="From doctors" tone="warning" />
        <Stat label="Dispensed" value={dispensed.length} hint="Handed over" tone="success" />
        <Stat label="Low stock" value={low.length} hint="10 or fewer" tone="danger" />
        <Stat label="Lines on the shelf" value={clinic.medicines.length} hint="Catalog" />
      </div>
      <div className="grid gap-6 xl:grid-cols-3">
        <Panel className="xl:col-span-2" id="prescriptions" title="Today’s prescriptions">
          <ul className="divide-y divide-border">
            {clinic.prescriptions.map((rx) => {
              const patient = findPatient(clinic, rx.patientId);
              const medicine = clinic.medicines.find((item) => item.id === rx.medicineId);
              const blocked = !medicine || medicine.stock < 1;
              return (
                <li key={rx.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
                  <div>
                    <p className="font-medium">{medicine?.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {patient?.name} · {rx.dose} · {rx.doctor}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Pill tone={rx.status === 'dispensed' ? 'success' : rx.status === 'pending' ? 'warning' : 'info'}>
                      {rx.status}
                    </Pill>
                    {rx.status !== 'dispensed' && (
                      <Button type="button" size="sm" disabled={blocked} onClick={() => dispense(rx.id)}>
                        {blocked ? 'Out of stock' : 'Dispense'}
                      </Button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </Panel>
        <Panel id="stock" title="Low stock" description="Counts fall when you dispense.">
          <ul className="flex flex-col gap-2">
            {clinic.medicines.map((item) => (
              <li key={item.id} className="flex items-center justify-between gap-2 text-sm">
                <span>
                  {item.name}
                  <span className="block text-xs text-muted-foreground">{item.category}</span>
                </span>
                <Pill tone={item.stock <= 10 ? 'danger' : 'success'}>{item.stock} left</Pill>
              </li>
            ))}
          </ul>
        </Panel>
      </div>
      <Panel id="dispensary-log" title="Dispensary log">
        <Activity surface="pharmacy" />
      </Panel>
    </div>
  );
}
