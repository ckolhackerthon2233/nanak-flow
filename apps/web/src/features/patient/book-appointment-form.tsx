'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useForm, useWatch } from 'react-hook-form';
import { QueryError, Skeleton, errorMessage } from '@/components/dashboard/query-state';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useBookingDirectory, useRequestAppointment } from './api';
import {
  bookingFormSchema,
  doctorsIn,
  localInputToIso,
  minBookingInput,
  type BookingFormValues,
} from './booking';

const selectClass =
  'h-10 w-full rounded-lg border border-input bg-transparent px-2.5 text-base md:h-9 md:text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-50 aria-invalid:border-destructive';

/** Patient requests an appointment; reception confirms or moves it. */
export function BookAppointmentForm({ onDone }: { onDone: () => void }) {
  const directory = useBookingDirectory(true);
  const request = useRequestAppointment();
  const {
    register,
    handleSubmit,
    control,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<BookingFormValues>({
    resolver: zodResolver(bookingFormSchema),
    defaultValues: { departmentId: '', doctorId: '', preferredAt: '', reason: '' },
  });

  const departmentId = useWatch({ control, name: 'departmentId' });

  const onSubmit = handleSubmit(async (values) => {
    await request
      .mutateAsync({
        departmentId: values.departmentId,
        doctorId: values.doctorId,
        preferredAt: localInputToIso(values.preferredAt),
        reason: values.reason.trim() || undefined,
      })
      .then(onDone)
      .catch(() => undefined);
  });

  if (directory.isPending) return <Skeleton className="h-64 rounded-xl" />;
  if (directory.isError)
    return <QueryError error={directory.error} onRetry={() => void directory.refetch()} />;

  const doctors = doctorsIn(directory.data.doctors, departmentId);

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
      <Field id="departmentId" label="Department" error={errors.departmentId?.message}>
        <select
          id="departmentId"
          className={selectClass}
          aria-invalid={!!errors.departmentId}
          {...register('departmentId', { onChange: () => setValue('doctorId', '') })}
        >
          <option value="">Select a department</option>
          {directory.data.departments.map((d) => (
            <option key={d.id} value={d.id}>
              {d.name}
            </option>
          ))}
        </select>
      </Field>

      <Field id="doctorId" label="Doctor" error={errors.doctorId?.message}>
        <select
          id="doctorId"
          className={selectClass}
          disabled={!departmentId}
          aria-invalid={!!errors.doctorId}
          {...register('doctorId')}
        >
          <option value="">{departmentId ? 'Select a doctor' : 'Choose a department first'}</option>
          {doctors.map((d) => (
            <option key={d.id} value={d.id}>
              {d.title ? `${d.title} ${d.name}` : d.name}
            </option>
          ))}
        </select>
      </Field>

      <Field id="preferredAt" label="Preferred date and time" error={errors.preferredAt?.message}>
        <Input
          id="preferredAt"
          type="datetime-local"
          min={minBookingInput()}
          aria-invalid={!!errors.preferredAt}
          {...register('preferredAt')}
        />
      </Field>

      <Field id="reason" label="Reason (optional)" error={errors.reason?.message}>
        <Input id="reason" maxLength={240} aria-invalid={!!errors.reason} {...register('reason')} />
      </Field>

      {request.isError && (
        <p role="alert" className="rounded-xl bg-danger-soft px-3 py-2 text-sm text-danger">
          {errorMessage(request.error)}
        </p>
      )}

      <div className="flex justify-end gap-2">
        <Button type="button" variant="ghost" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting ? 'Sending…' : 'Request appointment'}
        </Button>
      </div>
    </form>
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
