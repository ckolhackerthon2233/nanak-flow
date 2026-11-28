# Local Development

## Prerequisites

| Tool           | Version                                                                                   |
| -------------- | ----------------------------------------------------------------------------------------- |
| Node.js        | LTS (see `engines` in the root `package.json`)                                            |
| pnpm           | See the `packageManager` field in the root `package.json` (`corepack enable` installs it) |
| Docker Desktop | Recent version, for PostgreSQL                                                            |
| Git            | Any recent version                                                                        |

## First-time setup

```bash
# 1. Install dependencies
pnpm install

# 2. Environment files
cp apps/api/.env.example apps/api/.env
cp apps/web/.env.example apps/web/.env.local
# On Windows PowerShell: Copy-Item apps/api/.env.example apps/api/.env

# 3. Start PostgreSQL
docker compose up -d

# 4. Database
pnpm db:generate     # generate Prisma client
pnpm db:migrate      # apply migrations (creates one in dev if the schema changed)
pnpm db:seed         # seed fictional demo hospitals, patients and one login per role

# 5. Run both apps
pnpm dev
```

| Service       | URL                                                                                       |
| ------------- | ----------------------------------------------------------------------------------------- |
| Web           | http://localhost:3000                                                                     |
| API           | http://localhost:4000/api/v1                                                              |
| Health check  | http://localhost:4000/api/v1/health                                                       |
| Swagger UI    | http://localhost:4000/api/docs                                                            |
| Prisma Studio | `pnpm db:studio`                                                                          |
| PostgreSQL    | `localhost:5432`, db `nanak_flow`, user `postgres` / password `postgres` (**local only**) |

## Demo accounts

`pnpm db:seed` creates two fictional hospitals (Sunrise City Hospital and Lotus Valley Hospital), 9 patients with clinical history, and the logins below. Every name, phone number and record is made up. The seed is idempotent: re-running it resets the demo data. It refuses to run when `NODE_ENV=production`.

All accounts use the password in `SEED_DEMO_PASSWORD`, or `NanakFlow@Demo2026` when that is unset. Sign in at http://localhost:3000/login and you land in your role's portal. Set `NEXT_PUBLIC_DEMO_PASSWORD` in `apps/web/.env.local` to the same password to get one-click demo sign-in buttons on the login page.

| Email                              | Name             | Role / scope                             |
| ---------------------------------- | ---------------- | ---------------------------------------- |
| `superadmin@demo.nanakflow.test`   | Aarav Kapoor     | SUPER_ADMIN (platform)                   |
| `admin@demo.nanakflow.test`        | Simran Kaur      | HOSPITAL_ADMIN, Sunrise                  |
| `reception@demo.nanakflow.test`    | Pooja Sharma     | RECEPTIONIST, Sunrise                    |
| `doctor@demo.nanakflow.test`       | Dr. Arjun Mehta  | DOCTOR, Sunrise General Medicine         |
| `doctor2@demo.nanakflow.test`      | Dr. Harleen Gill | DOCTOR, Sunrise Cardiology               |
| `nurse@demo.nanakflow.test`        | Manpreet Sandhu  | NURSE, Sunrise wards GWA and ICU         |
| `lab@demo.nanakflow.test`          | Rohit Verma      | LAB_TECHNICIAN, Sunrise                  |
| `pharmacist@demo.nanakflow.test`   | Neha Joshi       | PHARMACIST, Sunrise                      |
| `billing@demo.nanakflow.test`      | Vikram Rao       | BILLING_OFFICER, Sunrise                 |
| `patient@demo.nanakflow.test`      | Gurpreet Singh   | PATIENT, MRN SUN-000101                  |
| `patient2@demo.nanakflow.test`     | Ananya Das       | PATIENT, MRN SUN-000102                  |
| `lotus.admin@demo.nanakflow.test`  | Kavita Nair      | HOSPITAL_ADMIN, Lotus (tenant isolation) |
| `lotus.doctor@demo.nanakflow.test` | Dr. Suresh Iyer  | DOCTOR, Lotus (tenant isolation)         |

The Lotus accounts exist to check that one hospital's staff can never see another hospital's patients.

## Root scripts

| Script             | Does                             |
| ------------------ | -------------------------------- |
| `pnpm dev`         | Runs web and API in watch mode   |
| `pnpm build`       | Builds all workspaces            |
| `pnpm lint`        | ESLint across workspaces         |
| `pnpm typecheck`   | `tsc --noEmit` across workspaces |
| `pnpm test`        | Runs all test suites             |
| `pnpm format`      | Prettier write                   |
| `pnpm db:generate` | `prisma generate`                |
| `pnpm db:migrate`  | `prisma migrate dev`             |
| `pnpm db:seed`     | Runs the Prisma seed             |
| `pnpm db:studio`   | Opens Prisma Studio              |

Run a script in a single workspace with `pnpm --filter @nanak-flow/web dev` or `pnpm --filter @nanak-flow/api test`. Workspace names are in each `package.json`.

## Email in development

`EMAIL_DELIVERY_MODE=log` (the default) prints every email (subject, recipient and text body) to the API console. **No real email is sent.** To test real delivery, set `EMAIL_DELIVERY_MODE=resend`, a valid `RESEND_API_KEY`, and an `EMAIL_FROM` on a verified domain.

## Common tasks

| Task                   | Command                                                                                                 |
| ---------------------- | ------------------------------------------------------------------------------------------------------- |
| Reset the database     | `pnpm --filter @nanak-flow/api exec prisma migrate reset` (drops all data, re-runs migrations and seed) |
| New migration          | Edit `schema.prisma`, then run `pnpm db:migrate` and name the migration                                 |
| Add a shadcn component | `pnpm --filter @nanak-flow/web dlx shadcn@latest add <component>`                                       |
| Add a dependency       | `pnpm --filter <workspace> add <pkg>`                                                                   |
| Stop Postgres          | `docker compose down` (add `-v` to delete the data volume)                                              |

## Troubleshooting

| Symptom                              | Fix                                                                                 |
| ------------------------------------ | ----------------------------------------------------------------------------------- |
| API exits with "Invalid environment" | Compare `apps/api/.env` with `.env.example`; the error lists the missing keys       |
| `Can't reach database server`        | Check that `docker compose ps` shows postgres as healthy and that port 5432 is free |
| Prisma client types are stale        | `pnpm db:generate`                                                                  |
| CORS errors in the browser           | `CORS_ORIGINS` must include `http://localhost:3000` exactly                         |
| Cookies not sent                     | Web and API must both use `localhost` (not a mix of `127.0.0.1` and `localhost`)    |
