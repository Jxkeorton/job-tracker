import { healthResponseSchema } from '@job-tracker/shared';
import { describe, expect, it } from 'vitest';
import { buildApp, type AppDeps } from './app';
import type { Db } from './db/scoped';
import type { Storage } from './storage';

const base = (pingDb: AppDeps['pingDb']): AppDeps => ({
  // Health never touches the db handle, only pingDb.
  db: {} as Db,
  pingDb,
  storage: {} as Storage,
  corsOrigins: [],
  config: {
    JWT_SECRET: 'test-secret-test-secret-test-secret-1234',
    ACCESS_TOKEN_TTL_SECONDS: 900,
    REFRESH_TOKEN_TTL_DAYS: 30,
  },
});

describe('GET /health', () => {
  it('returns 200 when the database answers', async () => {
    const app = await buildApp(base(async () => {}));
    const res = await app.inject('/health');
    expect(res.statusCode).toBe(200);
    expect(healthResponseSchema.parse(res.json())).toEqual({ status: 'ok', db: 'ok' });
  });

  it('returns 503 when the database is down', async () => {
    const app = await buildApp(
      base(async () => {
        throw new Error('down');
      }),
    );
    const res = await app.inject('/health');
    expect(res.statusCode).toBe(503);
    expect(healthResponseSchema.parse(res.json())).toEqual({ status: 'error', db: 'error' });
  });
});
