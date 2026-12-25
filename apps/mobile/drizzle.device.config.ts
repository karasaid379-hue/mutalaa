// device.db migrations: `pnpm --filter @mutalaa/mobile run db:generate`. An applied migration is never edited.
import { defineConfig } from 'drizzle-kit';

export default defineConfig({
  dialect: 'sqlite',
  driver: 'expo',
  schema: './src/db/device/schema.ts',
  out: './src/db/migrations/device',
});
