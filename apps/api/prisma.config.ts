import 'dotenv/config';
import { defineConfig } from 'prisma/config';

// `env()` from prisma/config throws when the variable is missing, which would break
// `prisma generate` (run on install) on a fresh clone. Commands that need a database
// (migrate, studio, seed) fail with a clear connection error instead.
export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
    seed: 'tsx prisma/seed.ts',
  },
  datasource: {
    url: process.env.DATABASE_URL ?? '',
  },
});
