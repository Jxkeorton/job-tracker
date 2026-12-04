import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { createApiClient, type TokenStorage } from './client';

const user = {
  id: '11111111-1111-4111-8111-111111111111',
  tenantId: '22222222-2222-4222-8222-222222222222',
  email: 'a@example.test',
  name: 'A',
  role: 'owner',
};
const session = (n: number) => ({
  accessToken: `access-${n}`,
  refreshToken: `refresh-${n}`,
  expiresIn: 900,
  user,
  tenantName: 'Firm',
});
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

function memoryStorage(initial: string | null): TokenStorage & { value: string | null } {
  const s = { value: initial, get: () => s.value, set: (t: string | null) => void (s.value = t) };
  return s;
}

const pong = z.object({ ok: z.boolean() });

describe('api client', () => {
  it('refreshes once on 401 and retries with the new token', async () => {
    const storage = memoryStorage('refresh-0');
    const fetchImpl = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
      const headers = init?.headers as Record<string, string>;
      if (String(url).endsWith('/auth/refresh')) return json(200, session(1));
      return headers.authorization === 'Bearer access-1'
        ? json(200, { ok: true })
        : json(401, { error: { code: 'unauthorized', message: 'expired' } });
    });
    const client = createApiClient({ baseUrl: 'http://api', storage, fetchImpl });

    expect(await client.request('/thing', pong)).toEqual({ ok: true });
    expect(storage.value).toBe('refresh-1');
  });

  it('shares a single refresh between concurrent requests', async () => {
    const storage = memoryStorage('refresh-0');
    const fetchImpl = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
      const headers = init?.headers as Record<string, string>;
      if (String(url).endsWith('/auth/refresh')) return json(200, session(1));
      return headers.authorization === 'Bearer access-1'
        ? json(200, { ok: true })
        : json(401, { error: { code: 'unauthorized', message: 'expired' } });
    });
    const client = createApiClient({ baseUrl: 'http://api', storage, fetchImpl });

    await Promise.all([client.request('/a', pong), client.request('/b', pong)]);
    const refreshCalls = fetchImpl.mock.calls.filter(([u]) => String(u).endsWith('/auth/refresh'));
    expect(refreshCalls).toHaveLength(1);
  });

  it('ends the session when the refresh token is rejected', async () => {
    const storage = memoryStorage('refresh-0');
    const onSession = vi.fn();
    const fetchImpl = vi.fn(async () =>
      json(401, { error: { code: 'unauthorized', message: 'no' } }),
    );
    const client = createApiClient({ baseUrl: 'http://api', storage, fetchImpl, onSession });

    await expect(client.request('/thing', pong)).rejects.toMatchObject({ status: 401 });
    expect(storage.value).toBeNull();
    expect(onSession).toHaveBeenLastCalledWith(null);
  });

  it('keeps the stored token when refresh fails for a non-auth reason', async () => {
    const storage = memoryStorage('refresh-0');
    const fetchImpl = vi.fn(async () =>
      json(503, { error: { code: 'internal', message: 'down' } }),
    );
    const client = createApiClient({ baseUrl: 'http://api', storage, fetchImpl });

    expect(await client.restore()).toBeNull();
    expect(storage.value).toBe('refresh-0');
  });

  it('login stores the refresh token and logout clears it', async () => {
    const storage = memoryStorage(null);
    const fetchImpl = vi.fn(async (url: string | URL | Request) =>
      String(url).endsWith('/auth/login')
        ? json(200, session(1))
        : new Response(null, { status: 204 }),
    );
    const client = createApiClient({ baseUrl: 'http://api', storage, fetchImpl });

    await client.login({ email: 'a@example.test', password: 'password1' });
    expect(storage.value).toBe('refresh-1');
    expect(client.getSession()?.accessToken).toBe('access-1');

    await client.logout();
    expect(storage.value).toBeNull();
    expect(client.getSession()).toBeNull();
  });

  it('surfaces the API error message', async () => {
    const fetchImpl = vi.fn(async () =>
      json(409, { error: { code: 'conflict', message: 'Email already registered' } }),
    );
    const client = createApiClient({
      baseUrl: 'http://api',
      storage: memoryStorage(null),
      fetchImpl,
    });
    await expect(
      client.register({ firmName: 'F', name: 'N', email: 'a@b.co', password: 'password1' }),
    ).rejects.toMatchObject({ status: 409, message: 'Email already registered' });
  });

  it('does not try to refresh when there is no stored token', async () => {
    const fetchImpl = vi.fn(async () =>
      json(401, { error: { code: 'unauthorized', message: 'no' } }),
    );
    const client = createApiClient({
      baseUrl: 'http://api',
      storage: memoryStorage(null),
      fetchImpl,
    });
    await expect(client.request('/x', pong)).rejects.toMatchObject({ status: 401 });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it('does not refresh on non-401 errors', async () => {
    const fetchImpl = vi.fn(async () => json(403, { error: { code: 'forbidden', message: 'no' } }));
    const client = createApiClient({
      baseUrl: 'http://api',
      storage: memoryStorage('r'),
      fetchImpl,
    });
    await expect(client.request('/x', pong)).rejects.toMatchObject({ status: 403 });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it('falls back to the status text for a non-JSON error body', async () => {
    const fetchImpl = vi.fn(
      async () => new Response('<html>', { status: 502, statusText: 'Bad Gateway' }),
    );
    const client = createApiClient({
      baseUrl: 'http://api',
      storage: memoryStorage(null),
      fetchImpl,
    });
    await expect(client.request('/x', pong)).rejects.toMatchObject({ message: 'Bad Gateway' });
  });

  it('logout still clears the local session if the server call fails', async () => {
    const storage = memoryStorage('refresh-0');
    const fetchImpl = vi.fn(async () => {
      throw new Error('offline');
    });
    const client = createApiClient({ baseUrl: 'http://api', storage, fetchImpl });
    await client.logout();
    expect(storage.value).toBeNull();
  });
});
