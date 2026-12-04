import type { AuthResponse, LoginBody, RegisterBody } from '@job-tracker/shared';
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { API_URL } from '../status';
import { createApiClient, localTokenStorage, type ApiClient } from './client';

interface AuthState {
  /** `loading` until the stored refresh token (if any) has been tried. */
  status: 'loading' | 'anonymous' | 'authenticated';
  session: AuthResponse | null;
  api: ApiClient;
  login: (body: LoginBody) => Promise<void>;
  register: (body: RegisterBody) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<AuthResponse | null>(null);
  const [ready, setReady] = useState(false);
  const api = useMemo(
    () => createApiClient({ baseUrl: API_URL, storage: localTokenStorage, onSession: setSession }),
    [],
  );

  useEffect(() => {
    void api.restore().finally(() => setReady(true));
  }, [api]);

  const value: AuthState = {
    status: !ready ? 'loading' : session ? 'authenticated' : 'anonymous',
    session,
    api,
    login: api.login,
    register: api.register,
    logout: api.logout,
  };
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
