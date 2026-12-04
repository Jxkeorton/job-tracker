import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { createNoteBodySchema, jobNoteListSchema, jobNoteSchema } from '@job-tracker/shared';
import { useAuth } from '../auth/AuthContext';
import { errorText } from './ui';
import { parseForm } from '../lib/forms';

export function JobNotes({ jobId }: { jobId: string }) {
  const { api } = useAuth();
  const qc = useQueryClient();
  const [error, setError] = useState<string | null>(null);
  const key = ['jobs', jobId, 'notes'];
  const notes = useQuery({
    queryKey: key,
    queryFn: () => api.request(`/jobs/${jobId}/notes`, jobNoteListSchema),
  });
  const add = useMutation({
    mutationFn: (body: unknown) =>
      api.request(`/jobs/${jobId}/notes`, jobNoteSchema, { method: 'POST', body }),
    onSuccess: () => qc.invalidateQueries({ queryKey: key }),
    onError: (e) => setError(e.message),
  });

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const result = parseForm(createNoteBodySchema, Object.fromEntries(new FormData(form)));
    if (!result.ok) return setError(result.errors.body ?? 'Write a note first');
    setError(null);
    add.mutate(result.data, { onSuccess: () => form.reset() });
  }

  return (
    <section aria-labelledby="notes-heading" className="mt-8 max-w-xl">
      <h2 id="notes-heading">Notes</h2>
      <form onSubmit={onSubmit} noValidate className="mb-4">
        <label className="block">
          <span className="sr-only">New note</span>
          <textarea name="body" rows={3} placeholder="Add a note…" />
        </label>
        {error && (
          <p role="alert" className={`${errorText} mt-1`}>
            {error}
          </p>
        )}
        <button className="btn-primary mt-2" disabled={add.isPending}>
          Add note
        </button>
      </form>
      {notes.isPending && <p>Loading…</p>}
      {notes.isError && <p className={errorText}>{notes.error.message}</p>}
      {notes.data?.items.length === 0 && <p className="meta">No notes yet.</p>}
      <ul className="rows">
        {notes.data?.items.map((n) => (
          <li key={n.id}>
            <p className="whitespace-pre-wrap">{n.body}</p>
            <div className="meta">
              {n.authorName} · {new Date(n.createdAt).toLocaleString()}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
