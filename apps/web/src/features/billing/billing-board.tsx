'use client';

import { Button } from '@/components/ui/button';
import { findPatient, money, type BillStatus } from '@/features/clinic/model';
import { useClinic } from '@/features/clinic/store';
import { Activity, DemoNote, Panel, Pill, Stat } from '@/features/clinic/widgets';

const tone: Record<BillStatus, 'success' | 'warning' | 'danger'> = {
  paid: 'success',
  ongoing: 'warning',
  unpaid: 'danger',
};

export function BillingBoard() {
  const clinic = useClinic((state) => state.clinic);
  const markPaid = useClinic((state) => state.markPaid);
  const sum = (status: BillStatus) =>
    clinic.bills.filter((bill) => bill.status === status).reduce((total, bill) => total + bill.amount, 0);

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Invoices</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Consults, labs, and medicines open a bill on their own. Marking one paid updates the patient portal.
        </p>
      </div>
      <DemoNote />
      <div className="grid gap-3 md:grid-cols-3">
        <Stat label="Paid" value={money(sum('paid'))} hint="Settled" tone="success" />
        <Stat label="Ongoing" value={money(sum('ongoing'))} hint="In progress" tone="warning" />
        <Stat label="Unpaid" value={money(sum('unpaid'))} hint="Still open" tone="danger" />
      </div>
      <Panel id="invoices" title="Invoice summary">
        <ul className="divide-y divide-border">
          {clinic.bills.map((bill) => {
            const patient = findPatient(clinic, bill.patientId);
            return (
              <li key={bill.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
                <div>
                  <p className="font-medium">
                    {bill.id.toUpperCase()} · {money(bill.amount)}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {patient?.name} · {bill.subject} · {bill.source}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Pill tone={tone[bill.status]}>{bill.status}</Pill>
                  {bill.status !== 'paid' && (
                    <Button type="button" size="sm" variant="outline" onClick={() => markPaid(bill.id)}>
                      Mark paid
                    </Button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      </Panel>
      <Panel id="cashier-log" title="Cashier log">
        <Activity surface="billing" />
      </Panel>
    </div>
  );
}
