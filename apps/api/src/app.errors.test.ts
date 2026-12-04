import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from './app';
import type { Db } from './db/scoped';
import type { Storage } from './storage';

// These paths fail before any database access, so a stub db is enough.
let app: Awaited<ReturnType<typeof buildApp>>;
beforeAll(async () => {
  app = await buildApp({
    db: {} as Db,
    pingDb: async () => {},
    storage: {} as Storage,
    corsOrigins: [],
    config: {
      JWT_SECRET: 'unit-test-secret-unit-test-secret-1234',
      ACCESS_TOKEN_TTL_SECONDS: 900,
      REFRESH_TOKEN_TTL_DAYS: 30,
    },
  });
});
afterAll(() => app.close());

describe('error handling', () => {
  it('maps Zod failures to 400 with a code', async () => {
    const res = await app.inject({ method: 'POST', url: '/auth/login', payload: {} });
    expect(res.statusCode).toBe(400);
    expect(res.json().error.code).toBe('validation_error');
  });

  it('maps malformed JSON to a 4xx JSON error', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/auth/login',
      headers: { 'content-type': 'application/json' },
      payload: '{bad',
    });
    expect(res.statusCode).toBe(400);
    expect(res.json().error.code).toBe('bad_request');
  });

  it('requires a Bearer header', async () => {
    for (const authorization of [undefined, 'Basic abc', 'Bearer ']) {
      const res = await app.inject({
        url: '/users',
        headers: authorization ? { authorization } : {},
      });
      expect(res.statusCode).toBe(401);
      expect(res.json().error.code).toBe('unauthorized');
    }
  });

  it('returns 404 as JSON for unknown routes', async () => {
    const res = await app.inject('/nope');
    expect(res.statusCode).toBe(404);
  });
});
