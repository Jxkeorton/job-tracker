import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  jobBoardSchema,
  jobStatusSchema,
  type Job,
  type JobBoard,
  type JobStatus,
} from '@job-tracker/shared';
import { useAuth } from '../auth/AuthContext';
import { JobFilters } from '../components/JobFilters';
import { StatusSelect } from '../components/StatusSelect';
import { statusBg, statusBorder } from '../components/StatusBadge';
import { SearchBox, errorText } from '../components/ui';
import { initials, moveJob } from '../lib/board';
import { queryString, statusLabels } from '../lib/forms';
import { useJobStatus } from '../lib/useJobStatus';
import { useListParams } from '../lib/useListParams';

const FILTER_KEYS = ['assigneeId', 'from', 'to'];

export function Board() {
  const { api } = useAuth();
  const qc = useQueryClient();
  const list = useListParams(FILTER_KEYS);
  const [error, setError] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState<JobStatus | null>(null);

  const key = [
    'jobs',
    'board',
    list.q,
    list.filters.assigneeId,
    list.filters.from,
    list.filters.to,
  ];
  const board = useQuery({
    queryKey: key,
    queryFn: () =>
      api.request(`/jobs/board${queryString({ q: list.q, ...list.filters })}`, jobBoardSchema),
  });

  const move = useJobStatus({
    // Move the card straight away; roll back if the API refuses.
    onMutate: async ({ id, status }) => {
      setError(null);
      await qc.cancelQueries({ queryKey: key });
      const previous = qc.getQueryData<JobBoard>(key);
      if (previous) qc.setQueryData(key, moveJob(previous, id, status));
      return { previous };
    },
    onError: (e, _v, ctx) => {
      const previous = (ctx as { previous?: JobBoard } | undefined)?.previous;
      if (previous) qc.setQueryData(key, previous);
      setError(e.message);
    },
  });

  const onDrop = (status: JobStatus, jobId: string) => {
    setDragOver(null);
    if (jobId) move.mutate({ id: jobId, status });
  };

  return (
    <main className="page-wide">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h1 className="mb-0">Job board</h1>
        <Link
          to="/jobs/new"
          className="inline-flex min-h-11 items-center rounded-full bg-ink px-5 font-semibold text-white no-underline shadow-md hover:bg-hivis-deep hover:text-ink"
        >
          + Add job
        </Link>
      </div>
      <SearchBox value={list.q} onChange={list.setQ} />
      <JobFilters values={list.filters} onChange={list.setFilter} showStatus={false} />
      {error && (
        <p role="alert" className={errorText}>
          {error}
        </p>
      )}
      {board.isPending && <p>Loading…</p>}
      {board.isError && <p className={errorText}>{board.error.message}</p>}
      {board.data && (
        <div className="-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-4 sm:mx-0 sm:px-0">
          {jobStatusSchema.options.map((status) => {
            const column = board.data.columns.find((c) => c.status === status);
            return (
              <section
                key={status}
                aria-label={statusLabels[status]}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragOver(status);
                }}
                onDragLeave={() => setDragOver((s) => (s === status ? null : s))}
                onDrop={(e) => {
                  e.preventDefault();
                  onDrop(status, e.dataTransfer.getData('text/plain'));
                }}
                className={`min-h-40 w-[18rem] shrink-0 snap-start rounded-2xl border-t-4 p-2 ${statusBorder[status]} ${
                  dragOver === status ? 'bg-hivis/30 outline-2 outline-ink' : 'bg-ink/5'
                }`}
              >
                <h2 className="mb-2 flex items-center justify-between px-1 text-xl">
                  {statusLabels[status]}
                  <span className={`rounded-sm px-2 text-base text-white ${statusBg[status]}`}>
                    {column?.total ?? 0}
                  </span>
                </h2>
                {column?.items.length === 0 && <p className="meta px-1 py-4">Drop a job here.</p>}
                {column?.items.map((job) => (
                  <Card
                    key={job.id}
                    job={job}
                    onMove={(s) => move.mutate({ id: job.id, status: s })}
                  />
                ))}
                {column && column.total > column.items.length && (
                  <p className="meta px-1">
                    Showing {column.items.length} of {column.total}. Use filters to narrow down.
                  </p>
                )}
              </section>
            );
          })}
        </div>
      )}
    </main>
  );
}

function Card({ job, onMove }: { job: Job; onMove: (s: JobStatus) => void }) {
  return (
    <article
      draggable
      onDragStart={(e) => e.dataTransfer.setData('text/plain', job.id)}
      className={`mb-2 cursor-grab rounded-xl border border-line border-l-8 bg-paper p-3 shadow-sm hover:shadow-md active:cursor-grabbing ${statusBorder[job.status]}`}
    >
      <Link to={`/jobs/${job.id}`} className="text-lg leading-tight">
        {job.title}
      </Link>
      <div className="meta mt-1">
        {job.customerName}, {job.siteAddress}
      </div>
      {job.dueDate && <div className="mt-1 text-sm font-semibold">Due {job.dueDate}</div>}
      <div className="mt-3 flex items-center justify-between gap-2">
        <span aria-label="Assignees" className="flex -space-x-1">
          {job.assignees.map((a) => (
            <span
              key={a.id}
              title={a.name}
              className="inline-flex size-7 items-center justify-center rounded-full border-2 border-paper bg-ink text-xs font-bold text-paper"
            >
              {initials(a.name)}
            </span>
          ))}
        </span>
        <StatusSelect value={job.status} onChange={onMove} label={`Move ${job.title} to`} />
      </div>
    </article>
  );
}
