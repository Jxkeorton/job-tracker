import {
  apiErrorSchema,
  authResponseSchema,
  type AuthResponse,
  type LoginBody,
  type RegisterBody,
} from '@job-tracker/shared';
import type { ZodType } from 'zod';

export class ApiRequestError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

export interface TokenStorage {
  get: () => string | null;
  set: (token: string | null) => void;
}

export const localTokenStorage: TokenStorage = {
  get: () => localStorage.getItem('jt.refreshToken'),
  set: (token) =>
    token === null
      ? localStorage.removeItem('jt.refreshToken')
      : localStorage.setItem('jt.refreshToken', token),
};

interface Options {
  baseUrl: string;
  storage: TokenStorage;
  fetchImpl?: typeof fetch;
  /** Called whenever the session starts, refreshes or ends. */
  onSession?: (session: AuthResponse | null) => void;
}

/**
 * The access token lives in memory only; the refresh token is persisted so a
 * reload can restore the session. A 401 triggers one shared refresh and a retry.
 */
export function createApiClient({ baseUrl, storage, fetchImpl, onSession }: Options) {
  const doFetch: typeof fetch = (...args) => (fetchImpl ?? fetch)(...args);
  let session: AuthResponse | null = null;
  let refreshing: Promise<AuthResponse | null> | null = null;

  function setSession(next: AuthResponse | null) {
    session = next;
    storage.set(next?.refreshToken ?? null);
    onSession?.(next);
  }

  async function send(path: string, init: { method?: string; body?: unknown; token?: string }) {
    const res = await doFetch(`${baseUrl}${path}`, {
      method: init.method ?? 'GET',
      headers: {
        ...(init.body !== undefined ? { 'content-type': 'application/json' } : {}),
        ...(init.token ? { authorization: `Bearer ${init.token}` } : {}),
      },
      body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
    });
    if (res.ok) return res;
    const parsed = apiErrorSchema.safeParse(await res.json().catch(() => null));
    throw new ApiRequestError(
      res.status,
      parsed.success ? parsed.data.error.message : res.statusText,
    );
  }

  async function parse<T>(res: Response, schema: ZodType<T>): Promise<T> {
    return schema.parse(await res.json());
  }

  /** Exchanges the stored refresh token for a new session. Concurrent calls share one request. */
  function refresh(): Promise<AuthResponse | null> {
    refreshing ??= (async () => {
      const refreshToken = storage.get();
      if (!refreshToken) return null;
      try {
        const res = await send('/auth/refresh', { method: 'POST', body: { refreshToken } });
        const next = await parse(res, authResponseSchema);
        setSession(next);
        return next;
      } catch (e) {
        // Only a rejected token ends the session; a network blip keeps it for next time.
        if (e instanceof ApiRequestError && e.status === 401) setSession(null);
        return null;
      } finally {
        refreshing = null;
      }
    })();
    return refreshing;
  }

  async function request<T>(
    path: string,
    schema: ZodType<T>,
    init: { method?: string; body?: unknown } = {},
  ): Promise<T> {
    const attempt = (token?: string) => send(path, { ...init, token });
    try {
      return await parse(await attempt(session?.accessToken), schema);
    } catch (e) {
      if (!(e instanceof ApiRequestError) || e.status !== 401) throw e;
      const next = await refresh();
      if (!next) throw e;
      return parse(await attempt(next.accessToken), schema);
    }
  }

  return {
    request,
    /** Restores a session from the stored refresh token, if any. */
    restore: refresh,
    getSession: () => session,
    async register(body: RegisterBody) {
      const res = await send('/auth/register', { method: 'POST', body });
      setSession(await parse(res, authResponseSchema));
    },
    async login(body: LoginBody) {
      const res = await send('/auth/login', { method: 'POST', body });
      setSession(await parse(res, authResponseSchema));
    },
    async logout() {
      const refreshToken = storage.get();
      setSession(null);
      if (refreshToken) {
        // Best effort: the local session is already gone either way.
        await send('/auth/logout', { method: 'POST', body: { refreshToken } }).catch(() => {});
      }
    },
  };
}

export type ApiClient = ReturnType<typeof createApiClient>;
