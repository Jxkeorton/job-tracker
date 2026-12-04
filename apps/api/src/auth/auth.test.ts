import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { authResponseSchema } from '@job-tracker/shared';
import { bearer, createTestApp, login, PASSWORD, registerFirm, uniqueEmail } from '../test/helpers';

let t: Awaited<ReturnType<typeof createTestApp>>;
beforeAll(async () => {
  t = await createTestApp();
});
afterAll(() => t.close());

const post = (url: string, payload: Record<string, unknown>) =>
  t.app.inject({ method: 'POST', url, payload });

describe('register', () => {
  it('creates a tenant and an owner and returns a session', async () => {
    const { session } = await registerFirm(t.app, 'Acme Builders');
    authResponseSchema.parse(session);
    expect(session.user.role).toBe('owner');
    expect(session.tenantName).toBe('Acme Builders');
  });

  it('rejects a duplicate email (case-insensitive)', async () => {
    const { email } = await registerFirm(t.app);
    const res = await post('/auth/register', {
      firmName: 'Other',
      name: 'X',
      email: email.toUpperCase(),
      password: PASSWORD,
    });
    expect(res.statusCode).toBe(409);
  });

  it('validates the body', async () => {
    const res = await post('/auth/register', { firmName: '', email: 'nope', password: 'short' });
    expect(res.statusCode).toBe(400);
    expect(res.json().error.code).toBe('validation_error');
  });

  it('never stores the plain password', async () => {
    const { email } = await registerFirm(t.app);
    const { rows } = await (t.db as unknown as { $client: import('pg').Pool }).$client.query(
      'select password_hash from users where email = $1',
      [email],
    );
    expect(rows[0].password_hash).toMatch(/^\$argon2id\$/);
  });
});

describe('login', () => {
  it('accepts the right password and rejects wrong password and unknown email alike', async () => {
    const { email } = await registerFirm(t.app);
    expect((await login(t.app, email, PASSWORD)).res.statusCode).toBe(200);
    const wrong = await login(t.app, email, 'wrong password!');
    const unknown = await login(t.app, uniqueEmail('ghost'), PASSWORD);
    expect(wrong.res.statusCode).toBe(401);
    expect(unknown.res.statusCode).toBe(401);
    expect(wrong.res.json()).toEqual(unknown.res.json());
  });
});

describe('protected routes', () => {
  it('rejects missing and bad tokens', async () => {
    expect((await t.app.inject('/users')).statusCode).toBe(401);
    const bad = await t.app.inject({ url: '/users', headers: bearer('not.a.jwt') });
    expect(bad.statusCode).toBe(401);
  });

  it('accepts a valid access token', async () => {
    const { session } = await registerFirm(t.app);
    const res = await t.app.inject({ url: '/users', headers: bearer(session.accessToken) });
    expect(res.statusCode).toBe(200);
  });
});

describe('refresh and logout', () => {
  it('rotates the refresh token and rejects the old one', async () => {
    const { session } = await registerFirm(t.app);
    const res = await post('/auth/refresh', { refreshToken: session.refreshToken });
    expect(res.statusCode).toBe(200);
    const next = authResponseSchema.parse(res.json());
    expect(next.refreshToken).not.toBe(session.refreshToken);
    expect(next.user.id).toBe(session.user.id);
  });

  it('revokes the whole family when a used token is replayed', async () => {
    const { session } = await registerFirm(t.app);
    const rotated = (await post('/auth/refresh', { refreshToken: session.refreshToken })).json();
    const replay = await post('/auth/refresh', { refreshToken: session.refreshToken });
    expect(replay.statusCode).toBe(401);
    const afterReplay = await post('/auth/refresh', { refreshToken: rotated.refreshToken });
    expect(afterReplay.statusCode).toBe(401);
  });

  it('logout revokes the refresh token', async () => {
    const { session } = await registerFirm(t.app);
    expect((await post('/auth/logout', { refreshToken: session.refreshToken })).statusCode).toBe(
      204,
    );
    expect((await post('/auth/refresh', { refreshToken: session.refreshToken })).statusCode).toBe(
      401,
    );
  });

  it('rejects an unknown refresh token', async () => {
    expect((await post('/auth/refresh', { refreshToken: 'nope' })).statusCode).toBe(401);
  });
});
