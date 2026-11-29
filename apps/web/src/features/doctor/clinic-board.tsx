'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  LAB_TESTS,
  WARD_ROOMS,
  findPatient,
  type VisitStatus,
} from '@/features/clinic/model';
import { useClinic } from '@/features/clinic/store';
import { Activity, DemoNote, Field, Panel, Pill, Stat, selectClass } from '@/features/clinic/widgets';

const visitTone: Record<VisitStatus, 'warning' | 'info' | 'success' | 'neutral'> = {
  booked: 'neutral',
  waiting: 'warning',
  'in-consult': 'info',
  done: 'success',
};

export function DoctorClinicBoard() {
  const clinic = useClinic((state) => state.clinic);
  const setVisitStatus = useClinic((state) => state.setVisitStatus);
  const saveDiagnosis = useClinic((state) => state.saveDiagnosis);
  const orderLab = useClinic((state) => state.orderLab);
  const prescribe = useClinic((state) => state.prescribe);
  const admit = useClinic((state) => state.admit);

  const [visitId, setVisitId] = useState(clinic.visits[0]?.id ?? '');
  const visit = clinic.visits.find((item) => item.id === visitId) ?? clinic.visits[0];
  const patient = visit ? findPatient(clinic, visit.patientId) : undefined;
  const [diagnosis, setDiagnosis] = useState(visit?.diagnosis ?? '');
  const [note, setNote] = useState('');
  const [test, setTest] = useState<string>(LAB_TESTS[0]);
  const [medicineId, setMedicineId] = useState(clinic.medicines[0]?.id ?? '');
  const [dose, setDose] = useState('Once daily for 5 days');
  const [room, setRoom] = useState<string>(WARD_ROOMS[3]);

  const open = clinic.visits.filter((item) => item.status !== 'done');
  const labs = clinic.labs.filter((item) => item.patientId === patient?.id);
  const scripts = clinic.prescriptions.filter((item) => item.patientId === patient?.id);
  const notes = clinic.notes.filter((item) => item.patientId === patient?.id);

  function choose(id: string) {
    setVisitId(id);
    const next = clinic.visits.find((item) => item.id === id);
    setDiagnosis(next?.diagnosis ?? '');
    setNote('');
  }

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Clinic today</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Call patients in, write the chart, send labs and prescriptions, and admit to the ward.
        </p>
      </div>
      <DemoNote />
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Still to see" value={open.length} hint="On today's list" />
        <Stat label="Waiting" value={clinic.visits.filter((item) => item.status === 'waiting').length} hint="Checked in" tone="warning" />
        <Stat label="In consult" value={clinic.visits.filter((item) => item.status === 'in-consult').length} hint="With a doctor" tone="info" />
        <Stat label="Results back" value={clinic.labs.filter((item) => item.status === 'reported').length} hint="On the chart" tone="success" />
      </div>

      <div className="grid gap-6 xl:grid-cols-5">
        <Panel className="xl:col-span-2" id="appointments" title="Appointments" description="Shared with reception and the patient portal.">
          <ul className="flex flex-col gap-2">
            {clinic.visits.map((item) => {
              const person = findPatient(clinic, item.patientId);
              const selected = item.id === visit?.id;
              return (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => choose(item.id)}
                    className={`w-full rounded-xl px-3 py-3 text-left ring-1 ring-foreground/5 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none ${selected ? 'bg-info-soft' : 'bg-background hover:bg-muted'}`}
                  >
                    <span className="flex items-center justify-between gap-2">
                      <span className="font-medium">{person?.name}</span>
                      <Pill tone={visitTone[item.status]}>{item.status}</Pill>
                    </span>
                    <span className="mt-1 block text-xs text-muted-foreground">
                      {item.whenLabel} · {item.specialty} · {item.clinician}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </Panel>

        {visit && patient && (
          <Panel
            id="consultation" className="xl:col-span-3"
            title={patient.name}
            description={`${visit.kind} · ${visit.location} · ${patient.mrn}`}
            action={<Pill tone={visitTone[visit.status]}>{visit.status}</Pill>}
          >
            <p className="text-sm">{visit.complaint}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              {visit.status !== 'in-consult' && visit.status !== 'done' && (
                <Button type="button" onClick={() => setVisitStatus(visit.id, 'in-consult')}>
                  Call in
                </Button>
              )}
              {visit.status === 'in-consult' && (
                <Button type="button" onClick={() => setVisitStatus(visit.id, 'done')}>
                  Finish consult
                </Button>
              )}
            </div>

            <form
              className="mt-5 grid gap-3"
              onSubmit={(event) => {
                event.preventDefault();
                saveDiagnosis(visit.id, diagnosis, note);
                setNote('');
              }}
            >
              <Field label="Diagnosis">
                <Input value={diagnosis} onChange={(event) => setDiagnosis(event.target.value)} placeholder="Working diagnosis" />
              </Field>
              <Field label="Note for the chart">
                <Input value={note} onChange={(event) => setNote(event.target.value)} placeholder="What you told the patient" />
              </Field>
              <Button type="submit" variant="secondary">
                Save to chart
              </Button>
            </form>

            <div className="mt-5 grid gap-4 md:grid-cols-2">
              <form
                className="flex flex-col gap-2"
                onSubmit={(event) => {
                  event.preventDefault();
                  orderLab(patient.id, test, visit.clinician);
                }}
              >
                <Field label="Order a test">
                  <select className={selectClass} value={test} onChange={(event) => setTest(event.target.value)}>
                    {LAB_TESTS.map((item) => (
                      <option key={item}>{item}</option>
                    ))}
                  </select>
                </Field>
                <Button type="submit" variant="outline">
                  Send to laboratory
                </Button>
              </form>
              <form
                className="flex flex-col gap-2"
                onSubmit={(event) => {
                  event.preventDefault();
                  prescribe(patient.id, medicineId, dose, visit.clinician);
                }}
              >
                <Field label="Prescribe">
                  <select className={selectClass} value={medicineId} onChange={(event) => setMedicineId(event.target.value)}>
                    {clinic.medicines.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.name} · {item.stock} in stock
                      </option>
                    ))}
                  </select>
                </Field>
                <Input value={dose} onChange={(event) => setDose(event.target.value)} aria-label="Dose" />
                <Button type="submit" variant="outline">
                  Send to pharmacy
                </Button>
              </form>
            </div>

            <form
              className="mt-4 flex flex-wrap items-end gap-2"
              onSubmit={(event) => {
                event.preventDefault();
                admit(patient.id, room);
              }}
            >
              <Field label="Admit to the ward">
                <select className={selectClass} value={room} onChange={(event) => setRoom(event.target.value)}>
                  {WARD_ROOMS.map((item) => (
                    <option key={item}>{item}</option>
                  ))}
                </select>
              </Field>
              <Button type="submit" variant="secondary">
                Admit
              </Button>
            </form>

            <div className="mt-5 grid gap-4 md:grid-cols-3">
              <div>
                <h3 className="text-sm font-semibold">Labs</h3>
                <ul className="mt-2 flex flex-col gap-2 text-sm">
                  {labs.length === 0 && <li className="text-muted-foreground">No orders yet.</li>}
                  {labs.map((item) => (
                    <li key={item.id}>
                      <span className="font-medium">{item.tests}</span>
                      <span className="mt-0.5 block text-xs text-muted-foreground">
                        {item.status}
                        {item.result ? ` · ${item.result}` : ''}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
              <div>
                <h3 className="text-sm font-semibold">Medicines</h3>
                <ul className="mt-2 flex flex-col gap-2 text-sm">
                  {scripts.length === 0 && <li className="text-muted-foreground">No prescriptions yet.</li>}
                  {scripts.map((item) => {
                    const medicine = clinic.medicines.find((med) => med.id === item.medicineId);
                    return (
                      <li key={item.id}>
                        <span className="font-medium">{medicine?.name}</span>
                        <span className="mt-0.5 block text-xs text-muted-foreground">{item.status}</span>
                      </li>
                    );
                  })}
                </ul>
              </div>
              <div>
                <h3 className="text-sm font-semibold">Chart notes</h3>
                <ul className="mt-2 flex flex-col gap-2 text-sm">
                  {notes.slice(0, 4).map((item) => (
                    <li key={item.id}>
                      <span className="font-medium">{item.author}</span>
                      <span className="mt-0.5 block text-xs text-muted-foreground">{item.body}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </Panel>
        )}
      </div>
      <Panel id="updates" title="Updates from other desks">
        <Activity surface="doctor" />
      </Panel>
    </div>
  );
}
