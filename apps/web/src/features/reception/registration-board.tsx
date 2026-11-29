'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { SPECIALTIES, findPatient, waitingIn } from '@/features/clinic/model';
import { useClinic } from '@/features/clinic/store';
import { Activity, DemoNote, Field, Panel, Pill, selectClass } from '@/features/clinic/widgets';

export function RegistrationBoard() {
  const clinic = useClinic((state) => state.clinic);
  const register = useClinic((state) => state.register);
  const [specialty, setSpecialty] = useState<string>(SPECIALTIES[0].name);
  const [name, setName] = useState('');
  const [dob, setDob] = useState('');
  const [sex, setSex] = useState<'F' | 'M'>('F');
  const [phone, setPhone] = useState('');
  const [insurance, setInsurance] = useState(true);
  const [ticket, setTicket] = useState<string | null>(null);

  const latest = clinic.visits[0];
  const latestPatient = latest ? findPatient(clinic, latest.patientId) : undefined;

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Patient registration</h1>
        <p className="mt-1 text-sm text-muted-foreground">New patient entry · front desk</p>
      </div>
      <DemoNote />
      <div className="grid gap-6 lg:grid-cols-[320px_1fr]">
        <Panel id="register" title="Patient details">
          <form
            className="flex flex-col gap-3"
            onSubmit={(event) => {
              event.preventDefault();
              if (!name.trim() || !dob) return;
              register({ name, dob, sex, phone, insurance, specialty });
              setTicket(name.trim());
              setName('');
              setPhone('');
            }}
          >
            <Field label="Full name">
              <Input value={name} onChange={(event) => setName(event.target.value)} required placeholder="Patient name" />
            </Field>
            <Field label="Date of birth">
              <Input type="date" value={dob} onChange={(event) => setDob(event.target.value)} required />
            </Field>
            <Field label="Sex">
              <select className={selectClass} value={sex} onChange={(event) => setSex(event.target.value as 'F' | 'M')}>
                <option value="F">Female</option>
                <option value="M">Male</option>
              </select>
            </Field>
            <Field label="Phone">
              <Input value={phone} onChange={(event) => setPhone(event.target.value)} placeholder="07…" />
            </Field>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={insurance} onChange={(event) => setInsurance(event.target.checked)} />
              Covered by insurance
            </label>
            <p className="text-sm text-muted-foreground">
              Destination: <span className="font-medium text-foreground">{specialty}</span>
            </p>
            <Button type="submit">Print ticket number</Button>
          </form>
          {ticket && latestPatient && (
            <p className="mt-4 rounded-xl bg-success-soft px-3 py-2 text-sm text-success">
              Ticket {latestPatient.mrn} for {latestPatient.name}. They are on the doctor list and a consult bill is open.
            </p>
          )}
        </Panel>

        <Panel id="polyclinic" title="Select polyclinic" description="Waiting counts come from the live queue.">
          <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {SPECIALTIES.map((item) => {
              const waiting = waitingIn(clinic, item.name);
              const selected = specialty === item.name;
              return (
                <li key={item.name}>
                  <button
                    type="button"
                    onClick={() => setSpecialty(item.name)}
                    className={`h-full w-full rounded-2xl p-4 text-left ring-1 ring-foreground/5 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none ${selected ? 'bg-info-soft' : 'bg-background hover:bg-muted'}`}
                  >
                    <span className="block font-medium">{item.name}</span>
                    <span className="mt-1 block text-xs text-muted-foreground">
                      {item.rooms} · {item.clinician}
                    </span>
                    <span className="mt-3 block">
                      <Pill tone={waiting > 3 ? 'warning' : 'success'}>{waiting} waiting</Pill>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </Panel>
      </div>

      <Panel id="queue" title="Today’s queue" description="Check-ins and bookings, including ones made from the patient portal.">
        <ul className="divide-y divide-border">
          {clinic.visits.map((visit) => {
            const person = findPatient(clinic, visit.patientId);
            return (
              <li key={visit.id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
                <span>
                  <span className="font-medium">{person?.name}</span>
                  <span className="mt-0.5 block text-xs text-muted-foreground">
                    {visit.whenLabel} · {visit.specialty} · {person?.mrn}
                  </span>
                </span>
                <Pill tone={visit.status === 'waiting' ? 'warning' : visit.status === 'done' ? 'success' : 'info'}>
                  {visit.status}
                </Pill>
              </li>
            );
          })}
        </ul>
      </Panel>
      <Panel id="desk-updates" title="Desk updates">
        <Activity surface="reception" />
      </Panel>
    </div>
  );
}
