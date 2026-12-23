import { migrate } from 'drizzle-orm/expo-sqlite/migrator';
import { AppError } from '@/lib/errors';

type MigrateArgs = Parameters<typeof migrate>;

/**
 * Applies the pending migrations in one transaction: when one fails, the schema, the rows and the migration table stay
 * as they were.
 */
export async function applyMigrations(
  db: MigrateArgs[0],
  migrations: MigrateArgs[1],
  database: 'user' | 'device',
): Promise<void> {
  try {
    await migrate(db, migrations);
  } catch (cause) {
    throw new AppError('migration_failed', { database, cause });
  }
}
