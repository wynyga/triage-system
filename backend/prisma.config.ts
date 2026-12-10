import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig } from 'prisma/config';

// Local development keeps one .env at the repository root; containers get real env vars.
const rootEnvFile = resolve(import.meta.dirname, '../.env');
if (existsSync(rootEnvFile)) {
  process.loadEnvFile(rootEnvFile);
}

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
  },
  // `env()` from prisma/config throws when the variable is missing, which would break
  // `prisma generate` (it needs no database). Commands that do need one fail with a clear error.
  datasource: {
    url: process.env.DATABASE_URL,
  },
});
