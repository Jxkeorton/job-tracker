import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  createJobBodySchema,
  jobPageSchema,
  jobSchema,
  jobStatusSchema,
  sitePageSchema,
  type Job,
} from '@job-tracker/shared';
import { useAuth } from '../auth/AuthContext';
import { JobFilters } from '../components/JobFilters';
import { JobNotes } from '../components/JobNotes';
import { JobPhotos } from '../components/JobPhotos';
import { StatusBadge } from '../components/StatusBadge';
import { StatusSelect } from '../components/StatusSelect';
import { Field, ListHeader, Pager, SearchBox } from '../components/ui';
import { parseForm, queryString, statusLabels, type FieldErrors } from '../lib/forms';
import { useJobStatus } from '../lib/useJobStatus';
import { useListParams } from '../lib/useListParams';
import { useStaff } from '../lib/useStaff';

const PAGE_SIZE = 20;

export function JobList() {
  const { api } = useAuth();
  const list = useListParams(['siteId', 'status', 'assigneeId', 'from', 'to']);
  const siteId = list.filters.siteId;
  const query = useQuery({
    queryKey: ['jobs', 'list', list.page, list.q, list.filters],
    queryFn: () =>
      api.request(
        `/jobs${queryString({ page: list.page, pageSize: PAGE_SIZE, q: list.q, ...list.filters })}`,
        jobPageSchema,
      ),
  });
  return (
    <main className="page">
      <ListHeader title="Jobs" addTo={`/jobs/new${queryString({ siteId })}`} addLabel="Add job" />
      {siteId && (
        <p>
          Filtered by site. <Link to="/jobs">Show all</Link>
        </p>
      )}
      <SearchBox value={list.q} onChange={list.setQ} />
      <JobFilters values={list.filters} onChange={list.setFilter} />
      {query.isPending && <p>Loading…</p>}
      {query.isError && <p className="text-danger font-semibold">{query.error.message}</p>}
      {query.data && (
        <>
          {query.data.items.length === 0 && <p>No jobs found.</p>}
          <ul className="rows">
            {query.data.items.map((j) => (
              <li key={j.id}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Link to={`/jobs/${j.id}`} className="text-lg">
                    {j.title}
                  </Link>
                  <StatusBadge status={j.status} />
                </div>
                <div className="meta">
                  {j.customerName}, {j.siteAddress}
                  {j.assignees.length > 0 && <> · {j.assignees.map((a) => a.name).join(', ')}</>}
                </div>
              </li>
            ))}
          </ul>
          <Pager
            page={list.page}
            pageSize={PAGE_SIZE}
            total={query.data.total}
            onPage={list.setPage}
          />
        </>
      )}
    </main>
  );
}

export function JobDetail() {
  const { id } = useParams();
  const { api, session } = useAuth();
  const worker = session?.user.role === 'worker';
  const [error, setError] = useState<string | null>(null);
  const job = useQuery({
    queryKey: ['jobs', id],
    queryFn: () => api.request(`/jobs/${id}`, jobSchema),
  });
  const setStatus = useJobStatus({
    onMutate: () => setError(null),
    onError: (e) => setError(e.message),
  });
  if (job.isPending) return <main className="page">Loading…</main>;
  if (job.isError)
    return <main className="page text-danger font-semibold">{job.error.message}</main>;
  const j = job.data;
  return (
    <main className="page">
      <h1>{j.title}</h1>
      <p>
        {!worker && (
          <>
            <Link to={`/jobs/${j.id}/edit`}>Edit</Link> ·{' '}
          </>
        )}
        <Link to={worker ? '/my-jobs' : '/jobs'}>
          {worker ? 'Back to my jobs' : 'Back to jobs'}
        </Link>
      </p>
      <dl>
        <dt>Status</dt>
        <dd>
          <StatusSelect
            worker={worker}
            value={j.status}
            disabled={setStatus.isPending}
            onChange={(status) => setStatus.mutate({ id: j.id, status })}
          />
          {error && (
            <span role="alert" className="text-danger font-semibold">
              {' '}
              {error}
            </span>
          )}
        </dd>
        <dt>Customer</dt>
        <dd>
          {worker ? (
            j.customerName
          ) : (
            <Link to={`/customers/${j.customerId}`}>{j.customerName}</Link>
          )}
        </dd>
        <dt>Site</dt>
        <dd>{worker ? j.siteAddress : <Link to={`/sites/${j.siteId}`}>{j.siteAddress}</Link>}</dd>
        <dt>Start date</dt>
        <dd>{j.startDate ?? '—'}</dd>
        <dt>Due date</dt>
        <dd>{j.dueDate ?? '—'}</dd>
        <dt>Assigned to</dt>
        <dd>{j.assignees.length ? j.assignees.map((a) => a.name).join(', ') : 'Nobody yet'}</dd>
        <dt>Description</dt>
        <dd className="whitespace-pre-wrap">{j.description ?? '—'}</dd>
      </dl>
      {!worker && <AssigneeEditor key={j.assignees.map((a) => a.id).join()} job={j} />}
      <JobNotes jobId={j.id} />
      <JobPhotos jobId={j.id} />
      <p className="meta">
        Created {new Date(j.createdAt).toLocaleString()} · Updated{' '}
        {new Date(j.updatedAt).toLocaleString()}
      </p>
    </main>
  );
}

/** Tick the people on the job and save; the API replaces the whole set. */
function AssigneeEditor({ job }: { job: Job }) {
  const { api } = useAuth();
  const qc = useQueryClient();
  const staff = useStaff();
  const [picked, setPicked] = useState(() => new Set(job.assignees.map((a) => a.id)));
  const [error, setError] = useState<string | null>(null);
  const save = useMutation({
    mutationFn: () =>
      api.request(`/jobs/${job.id}/assignees`, jobSchema, {
        method: 'PUT',
        body: { userIds: [...picked] },
      }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['jobs'] }),
    onError: (e) => setError(e.message),
  });
  const toggle = (userId: string) =>
    setPicked((prev) => {
      const next = new Set(prev);
      if (!next.delete(userId)) next.add(userId);
      return next;
    });
  return (
    <fieldset className="max-w-md">
      <legend>Assign staff</legend>
      {staff.isPending && <p>Loading…</p>}
      {staff.data?.users.map((u) => (
        <label key={u.id} className="flex min-h-11 items-center">
          <input type="checkbox" checked={picked.has(u.id)} onChange={() => toggle(u.id)} />{' '}
          {u.name} <small>({u.role})</small>
        </label>
      ))}
      {error && (
        <p role="alert" className="text-danger font-semibold">
          {error}
        </p>
      )}
      <button
        className="btn-primary mt-3"
        onClick={() => {
          setError(null);
          save.mutate();
        }}
        disabled={save.isPending}
      >
        Save assignees
      </button>
    </fieldset>
  );
}

export function JobForm() {
  const { id } = useParams();
  const [params] = useSearchParams();
  const { api } = useAuth();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [errors, setErrors] = useState<FieldErrors>({});

  const existing = useQuery({
    queryKey: ['jobs', id],
    queryFn: () => api.request(`/jobs/${id}`, jobSchema),
    enabled: !!id,
  });
  // The picker shows the first 100 sites by address; enough for a small firm.
  const sites = useQuery({
    queryKey: ['sites', 'options'],
    queryFn: () => api.request('/sites?pageSize=100', sitePageSchema),
  });

  const save = useMutation({
    mutationFn: (body: unknown) =>
      api.request(id ? `/jobs/${id}` : '/jobs', jobSchema, {
        method: id ? 'PATCH' : 'POST',
        body,
      }),
    onSuccess: async (job) => {
      await qc.invalidateQueries({ queryKey: ['jobs'] });
      void navigate(`/jobs/${job.id}`);
    },
    onError: (e) => setErrors({ _form: e.message }),
  });

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const result = parseForm(
      createJobBodySchema,
      Object.fromEntries(new FormData(e.currentTarget)),
    );
    setErrors(result.ok ? {} : result.errors);
    if (result.ok) save.mutate(result.data);
  }

  if ((id && existing.isPending) || sites.isPending) return <main className="page">Loading…</main>;
  const loadError = existing.error ?? sites.error;
  if (loadError) return <main className="page text-danger font-semibold">{loadError.message}</main>;
  if (!sites.data) return <main className="page">Loading…</main>;
  const j = existing.data;

  return (
    <main className="page">
      <h1>{id ? 'Edit job' : 'New job'}</h1>
      {sites.data.items.length === 0 && (
        <p>
          You need a site first. <Link to="/sites/new">Add a site</Link>
        </p>
      )}
      <form onSubmit={onSubmit} noValidate className="max-w-md">
        <Field label="Site" error={errors.siteId}>
          <select name="siteId" defaultValue={j?.siteId ?? params.get('siteId') ?? ''}>
            <option value="">Choose…</option>
            {sites.data.items.map((s) => (
              <option key={s.id} value={s.id}>
                {s.address} — {s.customerName}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Title" error={errors.title}>
          <input name="title" defaultValue={j?.title} />
        </Field>
        <Field label="Description" error={errors.description}>
          <textarea name="description" rows={4} defaultValue={j?.description ?? ''} />
        </Field>
        <Field label="Status" error={errors.status}>
          <select name="status" defaultValue={j?.status ?? 'enquiry'}>
            {jobStatusSchema.options.map((s) => (
              <option key={s} value={s}>
                {statusLabels[s]}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Start date" error={errors.startDate}>
          <input name="startDate" type="date" defaultValue={j?.startDate ?? ''} />
        </Field>
        <Field label="Due date" error={errors.dueDate}>
          <input name="dueDate" type="date" defaultValue={j?.dueDate ?? ''} />
        </Field>
        {errors._form && (
          <p role="alert" className="text-danger font-semibold">
            {errors._form}
          </p>
        )}
        <button disabled={save.isPending} className="btn-primary">
          Save
        </button>{' '}
        <Link to={id ? `/jobs/${id}` : '/jobs'} className="ml-3">
          Cancel
        </Link>
      </form>
    </main>
  );
}
