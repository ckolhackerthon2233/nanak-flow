'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { findPatient, type LabStatus } from '@/features/clinic/model';
import { useClinic } from '@/features/clinic/store';
import { Activity, DemoNote, Panel, Pill, Stat } from '@/features/clinic/widgets';

const tone: Record<LabStatus, 'neutral' | 'warning' | 'success'> = {
  unreceived: 'neutral',
  pending: 'warning',
  reported: 'success',
};

export function LabBoard() {
  const clinic = useClinic((state) => state.clinic);
  const receiveLab = useClinic((state) => state.receiveLab);
  const reportLab = useClinic((state) => state.reportLab);
  const [results, setResults] = useState<Record<string, string>>({});

  const unreceived = clinic.labs.filter((lab) => lab.status === 'unreceived').length;
  const pending = clinic.labs.filter((lab) => lab.status === 'pending').length;
  const reported = clinic.labs.filter((lab) => lab.status === 'reported').length;

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Laboratory orders</h1>
        <p className="mt-1 text-sm text-muted-foreground">Orders arrive from the doctor. Reported results land on the chart and the patient portal.</p>
      </div>
      <DemoNote />
      <div className="grid gap-3 sm:grid-cols-3">
        <Stat label="Unreceived" value={unreceived} hint="Need a sample" />
        <Stat label="Pending report" value={pending} hint="In the lab" tone="warning" />
        <Stat label="Reported" value={reported} hint="Released" tone="success" />
      </div>
      <Panel id="orders" title="Orders list">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-left text-sm">
            <thead className="text-xs text-muted-foreground">
              <tr>
                <th className="pb-2 font-medium">Order</th>
                <th className="pb-2 font-medium">Patient</th>
                <th className="pb-2 font-medium">Test</th>
                <th className="pb-2 font-medium">Status</th>
                <th className="pb-2 font-medium">Action</th>
              </tr>
            </thead>
            <tbody>
              {clinic.labs.map((lab) => {
                const patient = findPatient(clinic, lab.patientId);
                return (
                  <tr key={lab.id} className="border-t border-border">
                    <td className="py-3 font-medium">{lab.code}</td>
                    <td className="py-3">
                      {patient?.name}
                      <span className="block text-xs text-muted-foreground">{lab.orderedBy}</span>
                    </td>
                    <td className="py-3">{lab.tests}</td>
                    <td className="py-3">
                      <Pill tone={tone[lab.status]}>{lab.status}</Pill>
                      {lab.result && <span className="mt-1 block text-xs text-muted-foreground">{lab.result}</span>}
                    </td>
                    <td className="py-3">
                      {lab.status === 'unreceived' && (
                        <Button type="button" size="sm" onClick={() => receiveLab(lab.id)}>
                          Receive sample
                        </Button>
                      )}
                      {lab.status === 'pending' && (
                        <form
                          className="flex flex-wrap items-center gap-2"
                          onSubmit={(event) => {
                            event.preventDefault();
                            reportLab(lab.id, results[lab.id] ?? '');
                          }}
                        >
                          <Input
                            className="w-56"
                            aria-label={`Result for ${lab.code}`}
                            placeholder="Result"
                            value={results[lab.id] ?? ''}
                            onChange={(event) => setResults((current) => ({ ...current, [lab.id]: event.target.value }))}
                          />
                          <Button type="submit" size="sm">
                            Report
                          </Button>
                        </form>
                      )}
                      {lab.status === 'reported' && <span className="text-xs text-muted-foreground">Released</span>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Panel>
      <Panel id="lab-log" title="Lab log">
        <Activity surface="laboratory" />
      </Panel>
    </div>
  );
}
