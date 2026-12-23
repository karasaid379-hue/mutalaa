// user.db migrations: `pnpm --filter @mutalaa/mobile run db:generate`. An applied migration is never edited.
import { defineConfig } from 'drizzle-kit';

export default defineConfig({
  dialect: 'sqlite',
  driver: 'expo',
  schema: '../../packages/content-schema/dist/user/tables.js',
  out: './src/db/migrations/user',
});
