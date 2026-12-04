import { migrate } from 'drizzle-orm/node-postgres/migrator';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

// Resolved relative to the working directory (apps/api locally, /app in Docker).
export async function runMigrations(db: NodePgDatabase) {
  await migrate(db, { migrationsFolder: './drizzle' });
}
