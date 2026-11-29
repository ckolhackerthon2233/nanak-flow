'use client';

import { CalendarCheck, CalendarClock, ClipboardCheck, Hourglass, UserCheck } from 'lucide-react';
import { EmptyState } from '@/components/dashboard/empty-state';
import { PageHeader } from '@/components/dashboard/page-header';
import { ListSkeleton, QueryError, Skeleton, errorMessage } from '@/components/dashboard/query-state';
import { SectionCard } from '@/components/dashboard/section-card';
import { StatCard } from '@/components/dashboard/stat-card';
import { StatusPill } from '@/components/dashboard/status-pill';
import { Button } from '@/components/ui/button';
import {
  useCheckIn,
  useConfirmAppointment,
  useDayAppointments,
  useSetAppointmentStatus,
  type Appointment,
} from '@/features/appointments/api';
import {
  APPOINTMENT_STATUS_META,
  countByStatus,
  waitingByDepartment,
} from '@/features/appointments/status';
import { formatTime, toDateParam } from '@/lib/format';

export function ReceptionDashboard() {
  const today = toDateParam(new Date());
  const query = useDayAppointments(today);
  const rows = query.data ?? [];
  const counts = countByStatus(rows);
  const departments = waitingByDepartment(rows);
  const booked = rows.length - counts.CANCELLED;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Front desk"
        description="Today's arrivals, check-ins and requests, updated every minute."
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {query.isPending ? (
          Array.from({ length: 4 }, (_, i) => <Skeleton key={i} className="h-32 rounded-2xl" />)
        ) : (
          <>
            <StatCard
              label="Booked today"
              value={booked}
              icon={CalendarCheck}
              tone="info"
              progress={booked ? (counts.CHECKED_IN + counts.COMPLETED) / booked : 0}
              caption={`${counts.CHECKED_IN + counts.COMPLETED} arrived`}
            />
            <StatCard
              label="Expected arrivals"
              value={counts.SCHEDULED}
              icon={CalendarClock}
              caption="Scheduled, not yet checked in"
            />
            <StatCard
              label="Waiting"
              value={counts.CHECKED_IN}
              icon={Hourglass}
              tone="warning"
              emphasis={counts.CHECKED_IN > 0}
              caption="Checked in, not yet seen"
            />
            <StatCard
              label="Requests to confirm"
              value={counts.REQUESTED}
              icon={ClipboardCheck}
              tone="danger"
              emphasis={counts.REQUESTED > 0}
              caption="Booked by patients online"
            />
          </>
        )}
      </div>

      <div className="grid gap-6 xl:grid-cols-3">
        <SectionCard className="xl:col-span-2" title="Today's appointments">
          <AppointmentTable query={query} />
        </SectionCard>

        <SectionCard title="Waiting by department" description="Checked in vs. booked today">
          {query.isPending ? (
            <ListSkeleton rows={3} />
          ) : departments.length === 0 ? (
            <EmptyState icon={Hourglass} title="No bookings today" />
          ) : (
            <ul className="flex flex-col gap-3">
              {departments.map((d) => (
                <li key={d.id} className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between text-sm">
                    <span className="font-medium">{d.name}</span>
                    <span className="tabular-nums text-muted-foreground">
                      <span className="font-semibold text-foreground">{d.waiting}</span> / {d.total}
                    </span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-muted">
                    <div
                      className="h-full rounded-full bg-warning"
                      style={{ width: `${d.total ? (d.waiting / d.total) * 100 : 0}%` }}
                    />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </SectionCard>
      </div>
    </div>
  );
}

function AppointmentTable({ query }: { query: ReturnType<typeof useDayAppointments> }) {
  const checkIn = useCheckIn();
  const confirm = useConfirmAppointment();
  const setStatus = useSetAppointmentStatus();
  const error = checkIn.error ?? confirm.error ?? setStatus.error;

  if (query.isPending) return <ListSkeleton rows={5} />;
  if (query.isError) return <QueryError error={query.error} onRetry={() => void query.refetch()} />;
  if (query.data.length === 0)
    return <EmptyState icon={CalendarCheck} title="No appointments today" />;

  const busyId =
    (checkIn.isPending && checkIn.variables) ||
    (confirm.isPending && confirm.variables) ||
    (setStatus.isPending && setStatus.variables?.id) ||
    null;

  return (
    <div className="flex flex-col gap-3">
      {error && (
        <p role="alert" className="rounded-xl bg-danger-soft px-3 py-2 text-sm text-danger">
          {errorMessage(error)}
        </p>
      )}
      <div className="-mx-2 overflow-x-auto">
        <table className="w-full min-w-[640px] text-sm">
          <thead>
            <tr className="text-left text-xs text-muted-foreground">
              <th className="px-2 py-2 font-medium">Time</th>
              <th className="px-2 py-2 font-medium">Patient</th>
              <th className="px-2 py-2 font-medium">Doctor</th>
              <th className="px-2 py-2 font-medium">Status</th>
              <th className="px-2 py-2 text-right font-medium">
                <span className="sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {query.data.map((a) => (
              <AppointmentRow
                key={a.id}
                appointment={a}
                busy={busyId === a.id}
                onCheckIn={() => checkIn.mutate(a.id)}
                onConfirm={() => confirm.mutate(a.id)}
                onStatus={(status) => setStatus.mutate({ id: a.id, status })}
              />
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function AppointmentRow({
  appointment: a,
  busy,
  onCheckIn,
  onConfirm,
  onStatus,
}: {
  appointment: Appointment;
  busy: boolean;
  onCheckIn: () => void;
  onConfirm: () => void;
  onStatus: (status: 'CANCELLED' | 'NO_SHOW') => void;
}) {
  const meta = APPOINTMENT_STATUS_META[a.status];
  return (
    <tr className="border-t border-foreground/5">
      <td className="px-2 py-3 font-semibold tabular-nums text-info">{formatTime(a.scheduledAt)}</td>
      <td className="px-2 py-3">
        <p className="font-medium">
          {a.patient.firstName} {a.patient.lastName}
        </p>
        <p className="text-xs text-muted-foreground">{a.patient.mrn}</p>
      </td>
      <td className="px-2 py-3">
        <p>{a.doctor.name}</p>
        <p className="text-xs text-muted-foreground">{a.department.name}</p>
      </td>
      <td className="px-2 py-3">
        <StatusPill tone={meta.tone}>{meta.label}</StatusPill>
      </td>
      <td className="px-2 py-3">
        <div className="flex justify-end gap-2">
          {a.status === 'SCHEDULED' && (
            <>
              <Button size="sm" disabled={busy} onClick={onCheckIn}>
                <UserCheck aria-hidden />
                Check in
              </Button>
              <Button size="sm" variant="outline" disabled={busy} onClick={() => onStatus('NO_SHOW')}>
                No show
              </Button>
            </>
          )}
          {a.status === 'REQUESTED' && (
            <Button size="sm" disabled={busy} onClick={onConfirm}>
              Confirm
            </Button>
          )}
          {(a.status === 'SCHEDULED' || a.status === 'REQUESTED') && (
            <Button size="sm" variant="ghost" disabled={busy} onClick={() => onStatus('CANCELLED')}>
              Cancel
            </Button>
          )}
        </div>
      </td>
    </tr>
  );
}
