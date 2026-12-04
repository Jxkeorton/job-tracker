import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { jobPageSchema, type Job } from '@job-tracker/shared';
import { useAuth } from '../auth/AuthContext';
import { StatusSelect } from '../components/StatusSelect';
import { StatusBadge, statusBorder } from '../components/StatusBadge';
import { errorText } from '../components/ui';
import { todayIso } from '../lib/board';
import { queryString } from '../lib/forms';
import { useJobStatus } from '../lib/useJobStatus';

/** Mobile-first list for workers: today's jobs by default, or everything assigned to them. */
export function MyJobs() {
  const { api } = useAuth();
  const [all, setAll] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const today = todayIso();
  const jobs = useQuery({
    queryKey: ['jobs', 'mine', all ? 'all' : today],
    queryFn: () =>
      api.request(
        `/jobs${queryString({ pageSize: 100, today: all ? undefined : today })}`,
        jobPageSchema,
      ),
  });
  const setStatus = useJobStatus({
    onMutate: () => setError(null),
    onError: (e) => setError(e.message),
  });

  return (
    <main className="mx-auto w-full max-w-xl px-4 py-6">
      <h1 className="text-5xl">{all ? 'All my jobs' : 'My jobs today'}</h1>
      <p className="meta mb-4">{all ? 'Everything assigned to you.' : 'Booked and in progress.'}</p>
      <p className="mb-6">
        <button onClick={() => setAll((v) => !v)}>
          {all ? 'Show today only' : 'Show all my jobs'}
        </button>
      </p>
      {error && (
        <p role="alert" className={errorText}>
          {error}
        </p>
      )}
      {jobs.isPending && <p>Loading…</p>}
      {jobs.isError && <p className={errorText}>{jobs.error.message}</p>}
      {jobs.data?.items.length === 0 && (
        <p className="rounded-sm border-2 border-dashed border-line p-6 text-center text-lg">
          {all ? 'No jobs are assigned to you.' : 'Nothing booked for you today.'}
        </p>
      )}
      {jobs.data?.items.map((j) => (
        <JobCard
          key={j.id}
          job={j}
          disabled={setStatus.isPending}
          onStatus={(status) => setStatus.mutate({ id: j.id, status })}
        />
      ))}
      {jobs.data && jobs.data.total > jobs.data.items.length && (
        <p>
          Showing {jobs.data.items.length} of {jobs.data.total}.
        </p>
      )}
    </main>
  );
}

function JobCard({
  job,
  onStatus,
  disabled,
}: {
  job: Job;
  onStatus: (s: Job['status']) => void;
  disabled: boolean;
}) {
  return (
    <article
      className={`mb-4 rounded-sm border border-line border-l-8 bg-paper p-4 ${statusBorder[job.status]}`}
    >
      <div className="flex items-start justify-between gap-2">
        <h2 className="text-3xl leading-none">
          <Link to={`/jobs/${job.id}`}>{job.title}</Link>
        </h2>
        <StatusBadge status={job.status} />
      </div>
      <div className="mt-2 text-lg font-semibold">{job.siteAddress}</div>
      <div className="meta">
        {job.customerName}
        {job.startDate && ` · ${job.startDate}`}
        {job.dueDate && ` → ${job.dueDate}`}
      </div>
      <p className="mt-4">
        <StatusSelect
          worker
          value={job.status}
          disabled={disabled}
          label={`Status of ${job.title}`}
          onChange={onStatus}
        />
      </p>
    </article>
  );
}
