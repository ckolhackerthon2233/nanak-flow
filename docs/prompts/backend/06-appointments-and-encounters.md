# Backend 06 — Appointments and Encounters

## 1. Goal

Implement scheduling (doctor availability, booking, check-in, cancellation, no-show) and encounters, the clinical "visit" container that notes, orders, prescriptions, and invoices attach to.

## 2. Read first

- `docs/prompts/00-project-context.md`
- `docs/architecture/database-design.md`
- `docs/architecture/api-architecture.md` (realtime section)
- Prompts `02`, `03`

## 3. Scope

**In**: provider schedules/slots, appointments, the check-in queue, encounters (outpatient, emergency, inpatient link), encounter close, and reminder scheduling.
**Out**: admissions/beds (09), billing generation (10, which reacts to `encounter.closed`), and telemedicine.

## 4. Data model

```prisma
model ProviderSchedule {
  id           String   @id @default(uuid())
  hospitalId   String
  providerId   String                    // user id (doctor)
  departmentId String
  dayOfWeek    Int                       // 0-6
  startTime    String                    // "09:00" local hospital time
  endTime      String
  slotMinutes  Int      @default(15)
  validFrom    DateTime @db.Date
  validTo      DateTime? @db.Date
  @@index([hospitalId, providerId])
}

model ScheduleException {               // leave, holidays
  id          String   @id @default(uuid())
  hospitalId  String
  providerId  String
  startsAt    DateTime @db.Timestamptz
  endsAt      DateTime @db.Timestamptz
  reason      String?
}

model Appointment {
  id            String            @id @default(uuid())
  hospitalId    String
  patientId     String
  providerId    String
  departmentId  String
  startsAt      DateTime          @db.Timestamptz
  endsAt        DateTime          @db.Timestamptz
  type          AppointmentType   @default(CONSULTATION)
  status        AppointmentStatus @default(BOOKED)
  reason        String?           // short, non-clinical-detail reason
  bookedById    String
  bookedVia     BookingChannel    @default(RECEPTION)
  checkedInAt   DateTime?         @db.Timestamptz
  cancelledAt   DateTime?         @db.Timestamptz
  cancelReason  String?
  encounterId   String?           @unique
  reminderSentAt DateTime?        @db.Timestamptz
  createdAt     DateTime          @default(now()) @db.Timestamptz
  updatedAt     DateTime          @updatedAt @db.Timestamptz
  @@index([hospitalId, providerId, startsAt])
  @@index([hospitalId, patientId, startsAt])
  @@index([hospitalId, status, startsAt])
}
enum AppointmentType { CONSULTATION FOLLOW_UP PROCEDURE VACCINATION OTHER }
enum AppointmentStatus { BOOKED CONFIRMED CHECKED_IN IN_PROGRESS COMPLETED CANCELLED NO_SHOW }
enum BookingChannel { RECEPTION PATIENT_PORTAL PHONE }

model Encounter {
  id           String          @id @default(uuid())
  hospitalId   String
  patientId    String
  type         EncounterType
  status       EncounterStatus @default(OPEN)
  departmentId String
  attendingId  String
  startedAt    DateTime        @default(now()) @db.Timestamptz
  endedAt      DateTime?       @db.Timestamptz
  chiefComplaint String?
  triageLevel  Int?            // 1 (resuscitation) – 5 (non-urgent), ED only
  admissionId  String?         @unique
  createdAt    DateTime        @default(now()) @db.Timestamptz
  updatedAt    DateTime        @updatedAt @db.Timestamptz
  @@index([hospitalId, patientId, startedAt])
  @@index([hospitalId, attendingId, status])
}
enum EncounterType { OUTPATIENT EMERGENCY INPATIENT }
enum EncounterStatus { OPEN CLOSED CANCELLED }
```

Prevent double booking at the DB level: add a Postgres exclusion constraint via raw SQL in the migration (`btree_gist`, `EXCLUDE USING gist (provider_id WITH =, tstzrange(starts_at, ends_at) WITH &&) WHERE (status NOT IN ('CANCELLED','NO_SHOW'))`).

## 5. API endpoints

| Method        | Path                                                                         | Permission                          | Description                                                  |
| ------------- | ---------------------------------------------------------------------------- | ----------------------------------- | ------------------------------------------------------------ |
| GET/POST      | `/api/v1/schedules`                                                          | `schedule:read` / `schedule:manage` | Provider templates                                           |
| POST          | `/api/v1/schedules/exceptions`                                               | `schedule:manage`                   | Leave/holiday                                                |
| GET           | `/api/v1/availability`                                                       | `appointment:read`                  | `?providerId                                                 | departmentId&from&to` → free slots |
| POST          | `/api/v1/appointments`                                                       | `appointment:create`                | Book                                                         |
| GET           | `/api/v1/appointments`                                                       | `appointment:read`                  | Filter by date/provider/patient/status                       |
| PATCH         | `/api/v1/appointments/:id`                                                   | `appointment:update`                | Reschedule                                                   |
| POST          | `/api/v1/appointments/:id/cancel`                                            | `appointment:cancel`                | With reason                                                  |
| POST          | `/api/v1/appointments/:id/check-in`                                          | `appointment:check_in`              | → `CHECKED_IN`, appears in doctor queue                      |
| POST          | `/api/v1/appointments/:id/no-show`                                           | `appointment:update`                | Only after start + 15 min                                    |
| GET           | `/api/v1/queue`                                                              | `encounter:read`                    | Today's checked-in queue for the current provider/department |
| POST          | `/api/v1/encounters`                                                         | `encounter:create`                  | Start an encounter (from appointment or walk-in/ED)          |
| GET           | `/api/v1/encounters/:id`                                                     | `encounter:read`                    | Detail                                                       |
| POST          | `/api/v1/encounters/:id/close`                                               | `encounter:close`                   | Close                                                        |
| GET/POST/POST | `/api/v1/me/appointments`, `/me/appointments`, `/me/appointments/:id/cancel` | `PATIENT`                           | Self-service list/book/cancel                                |

## 6. Business rules & access control

- Availability = schedule slots − exceptions − existing non-cancelled appointments. Compute in the hospital timezone and store UTC.
- Status transitions (enforce with a transition map; invalid → 409 `INVALID_STATE_TRANSITION`): `BOOKED→CONFIRMED|CHECKED_IN|CANCELLED|NO_SHOW`, `CONFIRMED→CHECKED_IN|CANCELLED|NO_SHOW`, `CHECKED_IN→IN_PROGRESS|CANCELLED`, `IN_PROGRESS→COMPLETED`.
- Starting an encounter from an appointment sets the appointment to `IN_PROGRESS` and links `encounterId`. Closing the encounter sets the appointment to `COMPLETED`.
- Starting an encounter automatically creates an `ATTENDING` `CareTeamAssignment` for the attending doctor (ended when the encounter closes, unless the patient is admitted).
- A patient can have at most one OPEN outpatient encounter per department. EMERGENCY encounters require `triageLevel`.
- Closing requires at least one signed note **or** an explicit `closeWithoutNote` reason (audited). Emit `encounter.closed` (consumed by billing 10).
- Patient self-booking: only `CONSULTATION`/`FOLLOW_UP`, at least 2 h in advance, max 3 future bookings, cancel up to 2 h before.
- Marking a patient deceased (event from 03) cancels future appointments with reason `PATIENT_DECEASED` and sends no reminders.
- Reminders: a scheduled job (`@nestjs/schedule`) every 15 min sends a reminder 24 h before for `BOOKED/CONFIRMED` appointments with `reminderSentAt = null`. It must be idempotent.

## 7. Audit & notifications

- Audit: `appointment.booked|rescheduled|cancelled|checked_in|no_show`, `encounter.started|closed`.
- Email: `appointment-confirmation`, `appointment-rescheduled`, `appointment-cancelled`, `appointment-reminder`. Content: date/time, department, doctor name, location. **No reason/diagnosis.**
- Realtime: `queue.updated` to `hospital:<h>:department:<id>`, and `appointment.checked_in` to `user:<providerId>`.

## 8. Tests required

- `availability.spec.ts`: slots respect exceptions, existing bookings, and the timezone (DST boundary case).
- `double-booking.e2e-spec.ts`: two concurrent bookings of the same slot → one 201, one 409.
- `appointment-transitions.spec.ts`: every invalid transition → 409.
- `encounter.e2e-spec.ts`: start from appointment links both and creates a care team; close without a note → 400 unless a reason is given; close emits the event.
- `patient-booking.e2e-spec.ts`: within 2 h → 400; 4th booking → 400; patient cannot book for another patient.
- `reminder.job.spec.ts`: sends once and is idempotent.

## 9. Acceptance criteria

- [ ] Double booking prevented at the DB level, not just in code.
- [ ] All times stored UTC; API accepts and returns ISO 8601 with offset.
- [ ] Queue updates pushed over Socket.IO.
- [ ] Domain events emitted via `@nestjs/event-emitter` (documented in `api-architecture.md`).
