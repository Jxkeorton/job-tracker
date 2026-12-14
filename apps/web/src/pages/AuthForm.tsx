import { useState, type FormEvent } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { loginBodySchema, registerBodySchema } from '@job-tracker/shared';
import { useAuth } from '../auth/AuthContext';

const field =
  'mb-4 block text-sm font-bold text-muted [&>input]:mt-1 [&>input]:text-base [&>input]:font-normal [&>input]:normal-case';

export function AuthForm({ mode }: { mode: 'login' | 'register' }) {
  const { status, login, register } = useAuth();
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (status === 'authenticated') return <Navigate to="/" replace />;

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    const data = Object.fromEntries(new FormData(e.currentTarget));
    const parsed = (mode === 'login' ? loginBodySchema : registerBodySchema).safeParse(data);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Check the form');
      return;
    }
    setBusy(true);
    try {
      if (mode === 'login') await login(loginBodySchema.parse(data));
      else await register(registerBodySchema.parse(data));
      void navigate('/', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong');
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-md flex-col justify-center px-4 py-8">
      <div className="rounded-3xl border border-line bg-paper p-8 shadow-xl">
        <div className="hazard mb-6 h-1.5 rounded-full" aria-hidden="true" />
        <p className="font-display text-lg font-bold text-hivis-deep">Job Tracker</p>
        <h1>{mode === 'login' ? 'Log in' : 'Register your firm'}</h1>
        <form onSubmit={onSubmit}>
          {mode === 'register' && (
            <>
              <label className={field}>
                Firm name <input name="firmName" required />
              </label>
              <label className={field}>
                Your name <input name="name" required />
              </label>
            </>
          )}
          <label className={field}>
            Email <input name="email" type="email" autoComplete="email" required />
          </label>
          <label className={field}>
            Password{' '}
            <input
              name="password"
              type="password"
              minLength={mode === 'register' ? 8 : undefined}
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              required
            />
          </label>
          {error && (
            <p role="alert" className="mb-4 font-semibold text-danger">
              {error}
            </p>
          )}
          <button disabled={busy} className="btn-primary w-full">
            {mode === 'login' ? 'Log in' : 'Create firm'}
          </button>
        </form>
        <p className="mt-6">
          {mode === 'login' ? (
            <Link to="/register">Register a new firm</Link>
          ) : (
            <Link to="/login">Already registered? Log in</Link>
          )}
        </p>
      </div>
    </main>
  );
}
