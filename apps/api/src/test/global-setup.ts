import { PostgreSqlContainer } from '@testcontainers/postgresql';
import type { TestProject } from 'vitest/node';
import { createDb } from '../db/client';
import { runMigrations } from '../db/migrate';

declare module 'vitest' {
  export interface ProvidedContext {
    dbUrl: string;
  }
}

/** Starts one real Postgres for the whole run and applies the migrations to it. */
export default async function setup(project: TestProject) {
  const container = await new PostgreSqlContainer('postgres:17-alpine').start();
  const url = container.getConnectionUri();
  const { pool, db } = createDb(url);
  await runMigrations(db);
  await pool.end();
  project.provide('dbUrl', url);
  return async () => {
    await container.stop();
  };
}
