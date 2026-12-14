import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { Navigate } from 'react-router-dom';
import {
  inviteBodySchema,
  inviteResponseSchema,
  userListResponseSchema,
  type InviteResponse,
} from '@job-tracker/shared';
import { useAuth } from '../auth/AuthContext';
import { fetchHealth, statusLabel } from '../status';

function Team() {
  const { api } = useAuth();
  const qc = useQueryClient();
  const [error, setError] = useState<string | null>(null);
  const [invited, setInvited] = useState<InviteResponse | null>(null);

  const users = useQuery({
    queryKey: ['users'],
    queryFn: () => api.request('/users', userListResponseSchema),
  });

  const invite = useMutation({
    mutationFn: (body: unknown) =>
      api.request('/users/invite', inviteResponseSchema, {
        method: 'POST',
        body: inviteBodySchema.parse(body),
      }),
    onSuccess: (data) => {
      setInvited(data);
      void qc.invalidateQueries({ queryKey: ['users'] });
    },
    onError: (e) => setError(e.message),
  });

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setInvited(null);
    const form = e.currentTarget;
    invite.mutate(Object.fromEntries(new FormData(form)), { onSuccess: () => form.reset() });
  }

  return (
    <section className="mt-8">
      <h2>Team</h2>
      {users.isPending && <p>Loading…</p>}
      <ul className="rows">
        {users.data?.users.map((u) => (
          <li key={u.id} className="flex flex-wrap items-baseline justify-between gap-x-4">
            <span className="font-semibold">{u.name}</span>
            <span className="meta">
              {u.email} · {u.role}
            </span>
          </li>
        ))}
      </ul>
      <h3>Invite a colleague</h3>
      <form onSubmit={onSubmit} className="grid max-w-md gap-3">
        <input name="name" placeholder="Name" aria-label="Name" required />
        <input name="email" type="email" placeholder="Email" aria-label="Email" required />
        <select name="role" aria-label="Role" defaultValue="worker">
          <option value="worker">Worker</option>
          <option value="office">Office</option>
        </select>
        <button disabled={invite.isPending} className="btn-primary">
          Invite
        </button>
      </form>
      {error && (
        <p role="alert" className="mt-3 font-semibold text-danger">
          {error}
        </p>
      )}
      {invited && (
        <p className="mt-3 rounded-2xl border-2 border-hivis bg-paper p-4">
          Created {invited.user.email}. Give them this temporary password (shown once):{' '}
          <code className="font-mono font-bold">{invited.temporaryPassword}</code>
        </p>
      )}
    </section>
  );
}

export function Home() {
  const { session } = useAuth();
  const health = useQuery({
    queryKey: ['health'],
    queryFn: fetchHealth,
    refetchInterval: 10_000,
    retry: false,
  });
  const canManageTeam = session?.user.role === 'owner' || session?.user.role === 'office';
  // Workers have nothing to manage here: their day starts on their own job list.
  if (session?.user.role === 'worker') return <Navigate to="/my-jobs" replace />;

  return (
    <main className="page">
      <h1>{session?.tenantName}</h1>
      <p className="meta">
        Signed in as {session?.user.name} ({session?.user.role})
      </p>
      <p data-testid="api-status" className="meta">
        {statusLabel(health.data, health.isError)}
      </p>
      {canManageTeam && <Team />}
    </main>
  );
}
