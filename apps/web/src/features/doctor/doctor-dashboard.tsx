'use client';

import { CalendarCheck, Clock, Stethoscope, Users } from 'lucide-react';
import { EmptyState } from '@/components/dashboard/empty-state';
import { PageHeader } from '@/components/dashboard/page-header';
import { ListSkeleton, QueryError, Skeleton, errorMessage } from '@/components/dashboard/query-state';
import { SectionCard } from '@/components/dashboard/section-card';
import { StatCard } from '@/components/dashboard/stat-card';
import { StatusPill } from '@/components/dashboard/status-pill';
import { Button } from '@/components/ui/button';
import { useDayAppointments } from '@/features/appointments/api';
import { APPOINTMENT_STATUS_META, countByStatus } from '@/features/appointments/status';
import {
  ENCOUNTER_STATUS_META,
  useActiveEncounters,
  useEncounterTransition,
  type ActiveEncounter,
} from '@/features/encounters/api';
import { initials } from '@/features/session/role-labels';
import { useMe } from '@/features/session/use-me';
import { ageFrom, elapsedSince, formatTime, toDateParam } from '@/lib/format';

export function DoctorDashboard() {
  const { data: me } = useMe();
  const today = toDateParam(new Date());
  const encounters = useActiveEncounters();
  const schedule = useDayAppointments(today, me?.user.id, Boolean(me));

  const active = encounters.data ?? [];
  const inProgress = active.filter((e) => e.status === 'IN_PROGRESS').length;
  const waiting = active.filter((e) => e.status === 'CHECKED_IN').length;
  const appointments = (schedule.data ?? []).filter((a) => a.status !== 'CANCELLED');
  const counts = countByStatus(appointments);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={me ? `Good to see you, ${me.user.name.split(' ')[0]}` : 'Doctor dashboard'}
        description="Your worklist and today's clinic, updated every minute."
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {encounters.isPending ? (
          <StatSkeletons count={3} />
        ) : (
          <>
            <StatCard label="Open encounters" value={active.length} icon={Stethoscope} caption="Assigned to you or unclaimed" />
            <StatCard label="In consultation" value={inProgress} icon={Users} tone="success" />
            <StatCard
              label="Waiting to be seen"
              value={waiting}
              icon={Clock}
              tone="warning"
              emphasis={waiting > 0}
              caption={waiting > 0 ? 'Patients checked in and waiting' : 'Nobody waiting'}
            />
          </>
        )}
        {schedule.isPending ? (
          <StatSkeletons count={1} />
        ) : (
          <StatCard
            label="Today's appointments"
            value={appointments.length}
            icon={CalendarCheck}
            tone="info"
            progress={appointments.length ? counts.COMPLETED / appointments.length : 0}
            caption={`${counts.COMPLETED} of ${appointments.length} completed`}
          />
        )}
      </div>

      <div className="grid gap-6 xl:grid-cols-3">
        <SectionCard
          className="xl:col-span-2"
          title="Active encounters"
          description="Begin a consultation when the patient is called in."
        >
          <EncounterList query={encounters} meId={me?.user.id} />
        </SectionCard>

        <SectionCard title="Today's schedule" description={new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}>
          {schedule.isPending ? (
            <ListSkeleton rows={4} />
          ) : schedule.isError ? (
            <QueryError error={schedule.error} onRetry={() => void schedule.refetch()} />
          ) : appointments.length === 0 ? (
            <EmptyState icon={CalendarCheck} title="No appointments today" />
          ) : (
            <ol className="flex flex-col gap-1">
              {appointments.map((a) => {
                const meta = APPOINTMENT_STATUS_META[a.status];
                return (
                  <li key={a.id} className="flex items-center gap-3 rounded-xl px-2 py-2.5 hover:bg-muted/60">
                    <time
                      dateTime={a.scheduledAt}
                      className="w-14 shrink-0 text-sm font-semibold tabular-nums text-info"
                    >
                      {formatTime(a.scheduledAt)}
                    </time>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">
                        {a.patient.firstName} {a.patient.lastName}
                      </p>
                      <p className="truncate text-xs text-muted-foreground">
                        {a.reason ?? a.department.name}
                      </p>
                    </div>
                    <StatusPill tone={meta.tone}>{meta.label}</StatusPill>
                  </li>
                );
              })}
            </ol>
          )}
        </SectionCard>
      </div>
    </div>
  );
}

function StatSkeletons({ count }: { count: number }) {
  return Array.from({ length: count }, (_, i) => <Skeleton key={i} className="h-32 rounded-2xl" />);
}

function EncounterList({
  query,
  meId,
}: {
  query: ReturnType<typeof useActiveEncounters>;
  meId: string | undefined;
}) {
  const transition = useEncounterTransition();

  if (query.isPending) return <ListSkeleton rows={4} />;
  if (query.isError) return <QueryError error={query.error} onRetry={() => void query.refetch()} />;
  if (query.data.length === 0)
    return (
      <EmptyState
        icon={Stethoscope}
        title="No open encounters"
        description="Patients appear here once reception checks them in."
      />
    );

  return (
    <div className="flex flex-col gap-3">
      {transition.isError && (
        <p role="alert" className="rounded-xl bg-danger-soft px-3 py-2 text-sm text-danger">
          {errorMessage(transition.error)}
        </p>
      )}
      <ul className="flex flex-col gap-2">
        {query.data.map((e) => (
          <EncounterRow
            key={e.id}
            encounter={e}
            meId={meId}
            busy={transition.isPending && transition.variables?.id === e.id}
            onAction={(action) => transition.mutate({ id: e.id, action })}
          />
        ))}
      </ul>
    </div>
  );
}

function EncounterRow({
  encounter: e,
  meId,
  busy,
  onAction,
}: {
  encounter: ActiveEncounter;
  meId: string | undefined;
  busy: boolean;
  onAction: (action: 'begin' | 'complete') => void;
}) {
  const meta = ENCOUNTER_STATUS_META[e.status];
  const name = `${e.patient.firstName} ${e.patient.lastName}`;
  const mine = e.attending?.id === meId;
  const canBegin = e.status === 'CHECKED_IN' && (!e.attending || mine);
  const canComplete = e.status === 'IN_PROGRESS' && mine;

  return (
    <li className="flex flex-wrap items-center gap-3 rounded-xl p-3 ring-1 ring-foreground/5 sm:flex-nowrap">
      <span
        className="flex size-10 shrink-0 items-center justify-center rounded-full bg-info-soft text-xs font-semibold text-info"
        aria-hidden
      >
        {initials(name)}
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold">{name}</p>
        <p className="truncate text-xs text-muted-foreground">
          {e.patient.mrn} · {ageFrom(e.patient.dateOfBirth)} y · {e.patient.sex.toLowerCase()}
          {e.chiefComplaint ? ` · ${e.chiefComplaint}` : ''}
        </p>
      </div>
      <div className="flex items-center gap-3">
        <span className="text-xs whitespace-nowrap text-muted-foreground tabular-nums">
          <Clock className="mr-1 inline size-3.5" aria-hidden />
          {elapsedSince(e.startedAt)}
        </span>
        <StatusPill tone={meta.tone}>{meta.label}</StatusPill>
        {canBegin && (
          <Button size="sm" disabled={busy} onClick={() => onAction('begin')}>
            Begin
          </Button>
        )}
        {canComplete && (
          <Button size="sm" variant="outline" disabled={busy} onClick={() => onAction('complete')}>
            Complete
          </Button>
        )}
      </div>
    </li>
  );
}
