'use client';

import { CalendarClock, CalendarPlus, FileText, Hourglass, Stethoscope } from 'lucide-react';
import { useState } from 'react';
import { EmptyState } from '@/components/dashboard/empty-state';
import { PageHeader } from '@/components/dashboard/page-header';
import { ListSkeleton, QueryError, Skeleton, errorMessage } from '@/components/dashboard/query-state';
import { SectionCard } from '@/components/dashboard/section-card';
import { StatCard } from '@/components/dashboard/stat-card';
import { StatusPill } from '@/components/dashboard/status-pill';
import { Button } from '@/components/ui/button';
import { APPOINTMENT_STATUS_META, SELF_CANCELLABLE } from '@/features/appointments/status';
import { ENCOUNTER_STATUS_META, useMyEncounters, type MyEncounter } from '@/features/encounters/api';
import { useMe } from '@/features/session/use-me';
import { formatDate, formatDay, formatTime } from '@/lib/format';
import { useCancelMyAppointment, useMyAppointments, type MyAppointment } from './api';
import { BookAppointmentForm } from './book-appointment-form';
import { PatientQrCard } from './patient-qr-card';

const UPCOMING: readonly MyAppointment['status'][] = ['REQUESTED', 'SCHEDULED', 'CHECKED_IN'];

export function PatientDashboard() {
  const { data: me } = useMe();
  const appointments = useMyAppointments();
  const encounters = useMyEncounters();
  const [booking, setBooking] = useState(false);

  const upcoming = (appointments.data ?? [])
    .filter((a) => UPCOMING.includes(a.status))
    .sort((a, b) => a.scheduledAt.localeCompare(b.scheduledAt));
  const pending = upcoming.filter((a) => a.status === 'REQUESTED').length;
  const visits = (encounters.data ?? []).filter((e) => e.status === 'COMPLETED');

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={me ? `Hello, ${me.user.name.split(' ')[0]}` : 'My health'}
        description="Your appointments, visit summaries and check-in code."
        actions={
          !booking && (
            <Button onClick={() => setBooking(true)}>
              <CalendarPlus aria-hidden />
              Request appointment
            </Button>
          )
        }
      />

      <div className="grid gap-4 sm:grid-cols-3">
        {appointments.isPending ? (
          <>
            <Skeleton className="h-28 rounded-2xl" />
            <Skeleton className="h-28 rounded-2xl" />
          </>
        ) : (
          <>
            <StatCard
              label="Upcoming appointments"
              value={upcoming.length}
              icon={CalendarClock}
              caption={upcoming[0] ? `Next: ${formatDate(upcoming[0].scheduledAt)}` : 'Nothing booked'}
            />
            <StatCard
              label="Awaiting confirmation"
              value={pending}
              icon={Hourglass}
              tone="warning"
              caption={pending ? 'Reception will confirm the time' : 'No pending requests'}
            />
          </>
        )}
        {encounters.isPending ? (
          <Skeleton className="h-28 rounded-2xl" />
        ) : (
          <StatCard
            label="Completed visits"
            value={visits.length}
            icon={Stethoscope}
            tone="success"
            caption={visits[0] ? `Last: ${formatDate(visits[0].startedAt)}` : 'No visits yet'}
          />
        )}
      </div>

      <div className="grid gap-6 xl:grid-cols-3">
        <div className="flex flex-col gap-6 xl:col-span-2">
          {booking && (
            <SectionCard title="Request an appointment" description="Reception confirms the final time.">
              <BookAppointmentForm onDone={() => setBooking(false)} />
            </SectionCard>
          )}

          <SectionCard title="Upcoming appointments">
            {appointments.isPending ? (
              <ListSkeleton rows={3} />
            ) : appointments.isError ? (
              <QueryError error={appointments.error} onRetry={() => void appointments.refetch()} />
            ) : upcoming.length === 0 ? (
              <EmptyState
                icon={CalendarClock}
                title="No upcoming appointments"
                description="Request one and reception will confirm the time."
              />
            ) : (
              <ul className="flex flex-col divide-y divide-foreground/5">
                {upcoming.map((a) => (
                  <AppointmentRow key={a.id} appointment={a} />
                ))}
              </ul>
            )}
          </SectionCard>

          <SectionCard title="Recent visits" description="Diagnoses and signed notes from your care team.">
            {encounters.isPending ? (
              <ListSkeleton rows={3} />
            ) : encounters.isError ? (
              <QueryError error={encounters.error} onRetry={() => void encounters.refetch()} />
            ) : (encounters.data ?? []).length === 0 ? (
              <EmptyState icon={FileText} title="No visits yet" />
            ) : (
              <ul className="flex flex-col gap-3">
                {(encounters.data ?? []).slice(0, 5).map((e) => (
                  <VisitRow key={e.id} encounter={e} />
                ))}
              </ul>
            )}
          </SectionCard>
        </div>

        <PatientQrCard />
      </div>
    </div>
  );
}

function AppointmentRow({ appointment: a }: { appointment: MyAppointment }) {
  const cancel = useCancelMyAppointment();
  const day = formatDay(a.scheduledAt);
  const meta = APPOINTMENT_STATUS_META[a.status];
  return (
    <li className="flex flex-wrap items-center gap-4 py-3 first:pt-0 last:pb-0">
      <div className="flex size-14 shrink-0 flex-col items-center justify-center rounded-xl bg-info-soft text-info">
        <span className="text-[10px] font-medium uppercase">{day.month}</span>
        <span className="text-lg leading-none font-semibold">{day.day}</span>
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate font-medium">{a.doctor.name}</p>
        <p className="truncate text-sm text-muted-foreground">
          {a.department.name} · {day.weekday} {formatTime(a.scheduledAt)}
          {a.reason ? ` · ${a.reason}` : ''}
        </p>
        {cancel.isError && <p className="text-xs text-danger">{errorMessage(cancel.error)}</p>}
      </div>
      <StatusPill tone={meta.tone}>{meta.label}</StatusPill>
      {SELF_CANCELLABLE.includes(a.status) && (
        <Button
          size="sm"
          variant="ghost"
          disabled={cancel.isPending}
          onClick={() => cancel.mutate(a.id)}
        >
          {cancel.isPending ? 'Cancelling…' : 'Cancel'}
        </Button>
      )}
    </li>
  );
}

function VisitRow({ encounter: e }: { encounter: MyEncounter }) {
  const meta = ENCOUNTER_STATUS_META[e.status];
  const notes = e.clinicalNotes.filter((n) => n.signedAt);
  return (
    <li className="rounded-xl bg-muted/50 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="font-medium">{e.department?.name ?? 'Visit'}</p>
          <p className="text-xs text-muted-foreground">
            {formatDate(e.startedAt)}
            {e.attending ? ` · ${e.attending.name}` : ''}
          </p>
        </div>
        <StatusPill tone={meta.tone}>{meta.label}</StatusPill>
      </div>
      {e.diagnoses.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {e.diagnoses.map((d) => (
            <span key={d.id} className="rounded-full bg-card px-2.5 py-0.5 text-xs ring-1 ring-foreground/10">
              {d.code ? `${d.code} · ` : ''}
              {d.description}
            </span>
          ))}
        </div>
      )}
      {notes.map((n) => (
        <p key={n.id} className="mt-3 text-sm whitespace-pre-line text-muted-foreground">
          {n.body}
          {n.author && <span className="block text-xs">— {n.author.name}</span>}
        </p>
      ))}
    </li>
  );
}
