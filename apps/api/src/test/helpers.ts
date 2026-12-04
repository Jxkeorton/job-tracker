import { randomUUID } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { inject } from 'vitest';
import type { AuthResponse, InviteResponse } from '@job-tracker/shared';
import { buildApp } from '../app';
import { createDb } from '../db/client';
import type { Storage } from '../storage';

/** In-memory stand-in for object storage. `put` plays the part of the browser's PUT. */
export function createFakeStorage() {
  const objects = new Map<string, { size: number; contentType: string }>();
  const storage: Storage = {
    getUploadUrl: async (key, { contentType }) => ({
      url: `https://storage.test/upload/${key}`,
      headers: { 'content-type': contentType },
    }),
    getDownloadUrl: async (key) => `https://storage.test/download/${key}`,
    statObject: async (key) => objects.get(key) ?? null,
    deleteObject: async (key) => {
      objects.delete(key);
    },
  };
  return {
    storage,
    objects,
    put: (key: string, size = 1000, contentType = 'image/jpeg') =>
      void objects.set(key, { size, contentType }),
  };
}

export async function createTestApp() {
  const { pool, db } = createDb(inject('dbUrl'));
  const fake = createFakeStorage();
  const app = await buildApp({
    db,
    storage: fake.storage,
    pingDb: async () => {
      await pool.query('select 1');
    },
    corsOrigins: [],
    config: {
      JWT_SECRET: 'test-secret-test-secret-test-secret-1234',
      ACCESS_TOKEN_TTL_SECONDS: 900,
      REFRESH_TOKEN_TTL_DAYS: 30,
    },
  });
  return {
    app,
    db,
    fake,
    close: async () => {
      await app.close();
      await pool.end();
    },
  };
}

export const uniqueEmail = (label = 'user') => `${label}-${randomUUID()}@example.test`;
export const bearer = (token: string) => ({ authorization: `Bearer ${token}` });
export const PASSWORD = 'correct horse battery';

export async function registerFirm(app: FastifyInstance, firmName = 'Test Builders') {
  const email = uniqueEmail('owner');
  const res = await app.inject({
    method: 'POST',
    url: '/auth/register',
    payload: { firmName, name: 'Owner', email, password: PASSWORD },
  });
  if (res.statusCode !== 201) throw new Error(`register failed: ${res.body}`);
  return { email, session: res.json<AuthResponse>() };
}

export async function invite(app: FastifyInstance, accessToken: string, role: 'office' | 'worker') {
  const email = uniqueEmail(role);
  const res = await app.inject({
    method: 'POST',
    url: '/users/invite',
    headers: bearer(accessToken),
    payload: { name: `A ${role}`, email, role },
  });
  if (res.statusCode !== 201) throw new Error(`invite failed: ${res.body}`);
  return { email, ...res.json<InviteResponse>() };
}

export async function login(app: FastifyInstance, email: string, password: string) {
  const res = await app.inject({
    method: 'POST',
    url: '/auth/login',
    payload: { email, password },
  });
  return { res, session: res.statusCode === 200 ? res.json<AuthResponse>() : undefined };
}
