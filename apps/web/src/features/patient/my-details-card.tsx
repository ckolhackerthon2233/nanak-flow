'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import {
  BLOOD_GROUPS,
  updateMyProfileSchema,
  type UpdateMyProfile,
  type UpdateMyProfileInput,
} from '@nanak-flow/shared';
import { CheckCircle2, Lock, QrCode, UserRound } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { QueryError, Skeleton, errorMessage } from '@/components/dashboard/query-state';
import { SectionCard } from '@/components/dashboard/section-card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { formatDate } from '@/lib/format';
import { useMyProfile, useUpdateMyProfile, type MyProfile } from './api';
import { PatientQrCard } from './patient-qr-card';

const selectClass =
  'h-10 w-full rounded-lg border border-input bg-transparent px-2.5 text-base md:h-9 md:text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-50 aria-invalid:border-destructive';

/**
 * The patient keys in their contact and emergency details. Once the API reports the
 * profile as complete, the rotating check-in QR appears for doctors and pharmacists
 * to scan. The QR holds only an opaque token, never these details.
 */
export function MyDetailsSection() {
  const profile = useMyProfile();

  if (profile.isPending) {
    return (
      <div className="grid gap-6 xl:grid-cols-3">
        <Skeleton className="h-96 rounded-2xl xl:col-span-2" />
        <Skeleton className="h-96 rounded-2xl" />
      </div>
    );
  }
  if (profile.isError) {
    return <QueryError error={profile.error} onRetry={() => void profile.refetch()} />;
  }

  return (
    <div className="grid gap-6 xl:grid-cols-3">
      <div id="details" className="scroll-mt-20 xl:col-span-2">
        <DetailsCard profile={profile.data} />
      </div>
      <div id="qr" className="scroll-mt-20">
        {profile.data.complete ? <PatientQrCard /> : <LockedQrCard />}
      </div>
    </div>
  );
}

function DetailsCard({ profile }: { profile: MyProfile }) {
  const [editing, setEditing] = useState(!profile.complete);

  return (
    <SectionCard
      title={
        <span className="flex items-center gap-2">
          <UserRound className="size-4 text-info" aria-hidden />
          My details
        </span>
      }
      description={`${profile.firstName} ${profile.lastName} · MRN ${profile.mrn} · Born ${formatDate(profile.dateOfBirth)}`}
      action={
        profile.complete && !editing ? (
          <Button size="sm" variant="outline" onClick={() => setEditing(true)}>
            Edit
          </Button>
        ) : undefined
      }
    >
      {editing ? (
        <DetailsForm profile={profile} onSaved={() => setEditing(false)} />
      ) : (
        <DetailsSummary profile={profile} />
      )}
    </SectionCard>
  );
}

function DetailsSummary({ profile }: { profile: MyProfile }) {
  const contact = profile.emergencyContacts[0];
  const rows: [string, string][] = [
    ['Phone', profile.phone ?? '—'],
    ['Address', profile.address ?? '—'],
    ['Blood group', profile.bloodGroup ?? 'Not recorded'],
    [
      'Insurance',
      profile.insuranceProvider
        ? `${profile.insuranceProvider}${profile.insurancePolicyNumber ? ` · ${profile.insurancePolicyNumber}` : ''}`
        : 'None',
    ],
    ['Emergency contact', contact ? `${contact.name} (${contact.relationship}) · ${contact.phone}` : '—'],
  ];
  return (
    <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
      {rows.map(([label, value]) => (
        <div key={label} className="min-w-0">
          <dt className="text-xs text-muted-foreground">{label}</dt>
          <dd className="truncate text-sm font-medium">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

function DetailsForm({ profile, onSaved }: { profile: MyProfile; onSaved: () => void }) {
  const update = useUpdateMyProfile();
  const contact = profile.emergencyContacts[0];
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<UpdateMyProfileInput, unknown, UpdateMyProfile>({
    resolver: zodResolver(updateMyProfileSchema),
    defaultValues: {
      phone: profile.phone ?? '',
      address: profile.address ?? '',
      bloodGroup: (BLOOD_GROUPS as readonly string[]).includes(profile.bloodGroup ?? '')
        ? (profile.bloodGroup as UpdateMyProfileInput['bloodGroup'])
        : undefined,
      insuranceProvider: profile.insuranceProvider ?? '',
      insurancePolicyNumber: profile.insurancePolicyNumber ?? '',
      emergencyContact: {
        name: contact?.name ?? '',
        relationship: contact?.relationship ?? '',
        phone: contact?.phone ?? '',
      },
    },
  });

  const onSubmit = handleSubmit(async (values) => {
    await update
      .mutateAsync(values)
      .then(onSaved)
      .catch(() => undefined);
  });

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
      {!profile.complete && (
        <p className="rounded-xl bg-info-soft px-3 py-2 text-sm text-info">
          Fill in your details to get your check-in QR code.
        </p>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="phone" label="Phone" error={errors.phone?.message}>
          <Input id="phone" type="tel" autoComplete="tel" aria-invalid={!!errors.phone} {...register('phone')} />
        </Field>
        <Field id="bloodGroup" label="Blood group (optional)" error={errors.bloodGroup?.message}>
          <select
            id="bloodGroup"
            className={selectClass}
            {...register('bloodGroup', { setValueAs: (v: string) => v || undefined })}
          >
            <option value="">Not sure</option>
            {BLOOD_GROUPS.map((g) => (
              <option key={g} value={g}>
                {g}
              </option>
            ))}
          </select>
        </Field>
        <div className="sm:col-span-2">
          <Field id="address" label="Address" error={errors.address?.message}>
            <Input
              id="address"
              autoComplete="street-address"
              maxLength={240}
              aria-invalid={!!errors.address}
              {...register('address')}
            />
          </Field>
        </div>
        <Field id="insuranceProvider" label="Insurance provider (optional)" error={errors.insuranceProvider?.message}>
          <Input id="insuranceProvider" maxLength={120} {...register('insuranceProvider')} />
        </Field>
        <Field
          id="insurancePolicyNumber"
          label="Policy number (optional)"
          error={errors.insurancePolicyNumber?.message}
        >
          <Input id="insurancePolicyNumber" maxLength={60} {...register('insurancePolicyNumber')} />
        </Field>
      </div>

      <fieldset className="flex flex-col gap-4 rounded-xl border border-foreground/10 p-4">
        <legend className="px-1 text-sm font-medium">Emergency contact</legend>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field id="ecName" label="Name" error={errors.emergencyContact?.name?.message}>
            <Input id="ecName" aria-invalid={!!errors.emergencyContact?.name} {...register('emergencyContact.name')} />
          </Field>
          <Field id="ecRelationship" label="Relationship" error={errors.emergencyContact?.relationship?.message}>
            <Input
              id="ecRelationship"
              aria-invalid={!!errors.emergencyContact?.relationship}
              {...register('emergencyContact.relationship')}
            />
          </Field>
          <Field id="ecPhone" label="Phone" error={errors.emergencyContact?.phone?.message}>
            <Input
              id="ecPhone"
              type="tel"
              aria-invalid={!!errors.emergencyContact?.phone}
              {...register('emergencyContact.phone')}
            />
          </Field>
        </div>
      </fieldset>

      {update.isError && (
        <p role="alert" className="rounded-xl bg-danger-soft px-3 py-2 text-sm text-danger">
          {errorMessage(update.error)}
        </p>
      )}

      <div className="flex justify-end gap-2">
        {profile.complete && (
          <Button type="button" variant="ghost" onClick={onSaved}>
            Cancel
          </Button>
        )}
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting ? 'Saving…' : profile.complete ? 'Save changes' : 'Save and get my QR code'}
        </Button>
      </div>
    </form>
  );
}

function LockedQrCard() {
  return (
    <SectionCard
      title={
        <span className="flex items-center gap-2">
          <QrCode className="size-4 text-info" aria-hidden />
          Check-in code
        </span>
      }
      description="Doctors and pharmacists scan this to open your record."
      bodyClassName="flex flex-col items-center gap-4 text-center"
    >
      <div className="flex size-[200px] items-center justify-center rounded-2xl bg-muted">
        <Lock className="size-10 text-muted-foreground" aria-hidden />
      </div>
      <p className="text-sm text-muted-foreground">
        Your QR code appears here once your phone, address and emergency contact are saved.
      </p>
      <ul className="flex flex-col gap-1 text-left text-xs text-muted-foreground">
        {['Phone number', 'Home address', 'Emergency contact'].map((item) => (
          <li key={item} className="flex items-center gap-2">
            <CheckCircle2 className="size-3.5 text-muted-foreground/60" aria-hidden />
            {item}
          </li>
        ))}
      </ul>
    </SectionCard>
  );
}

function Field({
  id,
  label,
  error,
  children,
}: {
  id: string;
  label: string;
  error: string | undefined;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      {children}
      {error && <p className="text-xs text-destructive">{error}</p>}
    </div>
  );
}
