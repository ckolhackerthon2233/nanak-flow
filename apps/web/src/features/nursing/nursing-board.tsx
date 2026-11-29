'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import type { WardStatus } from '@/features/clinic/model';
import { useClinic } from '@/features/clinic/store';
import { Activity, DemoNote, Field, Panel, Pill, Stat, selectClass } from '@/features/clinic/widgets';

const tone: Record<WardStatus, 'success' | 'warning' | 'danger' | 'neutral'> = {
  stable: 'success',
  watch: 'warning',
  critical: 'danger',
  outpatient: 'neutral',
};

export function NursingBoard() {
  const clinic = useClinic((state) => state.clinic);
  const addVital = useClinic((state) => state.addVital);
  const admitted = clinic.patients.filter((patient) => patient.wardRoom);
  const [patientId, setPatientId] = useState(admitted[0]?.id ?? clinic.patients[0]?.id ?? '');
  const [body, setBody] = useState('BP 120/80, pulse 78, comfortable.');
  const [status, setStatus] = useState<WardStatus>('stable');

  const critical = admitted.filter((patient) => patient.wardStatus === 'critical');

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Ward and patient monitoring</h1>
        <p className="mt-1 text-sm text-muted-foreground">Beds fill when a doctor admits someone. Vitals go back onto the chart.</p>
      </div>
      <DemoNote />
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Beds in use" value={admitted.length} hint="Admitted" />
        <Stat label="On the ward list" value={clinic.patients.length} hint="Known patients" tone="info" />
        <Stat label="Critical" value={critical.length} hint="Needs a doctor" tone="danger" />
        <Stat
          label="Stable"
          value={admitted.filter((patient) => patient.wardStatus === 'stable').length}
          hint="Settled"
          tone="success"
        />
      </div>

      <div className="grid gap-6 xl:grid-cols-3">
        <Panel className="xl:col-span-2" id="rooms" title="Rooms" description="Status changes as soon as you save vitals.">
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {['Room 201', 'Room 202', 'Room 203', 'Room 204', 'Room 205', 'Room 206'].map((room) => {
              const patient = clinic.patients.find((item) => item.wardRoom === room);
              return (
                <li key={room} className="rounded-2xl bg-background p-4 ring-1 ring-foreground/5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-semibold">{room}</p>
                    {patient ? <Pill tone={tone[patient.wardStatus]}>{patient.wardStatus}</Pill> : <Pill>Empty</Pill>}
                  </div>
                  {patient ? (
                    <>
                      <p className="mt-2 font-medium">{patient.name}</p>
                      <p className="mt-1 text-xs text-muted-foreground">{patient.condition}</p>
                      <Button type="button" variant="outline" size="sm" className="mt-3" onClick={() => setPatientId(patient.id)}>
                        Record vitals
                      </Button>
                    </>
                  ) : (
                    <p className="mt-2 text-sm text-muted-foreground">Waiting for an admission from the doctor portal.</p>
                  )}
                </li>
              );
            })}
          </ul>
        </Panel>
        <div className="flex flex-col gap-6">
          <Panel id="alerts" title="Critical alerts">
            {critical.length === 0 ? (
              <p className="text-sm text-muted-foreground">No critical beds right now.</p>
            ) : (
              <ul className="flex flex-col gap-2">
                {critical.map((patient) => (
                  <li key={patient.id} className="rounded-xl bg-danger-soft px-3 py-2 text-sm text-danger">
                    <span className="font-medium">{patient.wardRoom}</span> · {patient.name}
                    <span className="mt-0.5 block">{patient.condition}</span>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
          <Panel id="vitals" title="Vitals">
            <form
              className="flex flex-col gap-3"
              onSubmit={(event) => {
                event.preventDefault();
                addVital(patientId, body, status);
              }}
            >
              <Field label="Patient">
                <select className={selectClass} value={patientId} onChange={(event) => setPatientId(event.target.value)}>
                  {clinic.patients.map((patient) => (
                    <option key={patient.id} value={patient.id}>
                      {patient.name}
                      {patient.wardRoom ? ` · ${patient.wardRoom}` : ''}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Reading">
                <Input value={body} onChange={(event) => setBody(event.target.value)} />
              </Field>
              <Field label="Ward status">
                <select className={selectClass} value={status} onChange={(event) => setStatus(event.target.value as WardStatus)}>
                  <option value="stable">Stable</option>
                  <option value="watch">Watch</option>
                  <option value="critical">Critical</option>
                  <option value="outpatient">Outpatient</option>
                </select>
              </Field>
              <Button type="submit">Save vitals</Button>
            </form>
          </Panel>
        </div>
      </div>
      <Panel id="handover" title="Handover">
        <Activity surface="nursing" />
      </Panel>
    </div>
  );
}
