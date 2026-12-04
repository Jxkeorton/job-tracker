import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  createSiteBodySchema,
  customerPageSchema,
  sitePageSchema,
  siteSchema,
} from '@job-tracker/shared';
import { useAuth } from '../auth/AuthContext';
import { Field, ListHeader, Pager, SearchBox } from '../components/ui';
import { parseForm, queryString, type FieldErrors } from '../lib/forms';
import { useListParams } from '../lib/useListParams';

const PAGE_SIZE = 20;

export function SiteList() {
  const { api } = useAuth();
  const list = useListParams(['customerId']);
  const customerId = list.filters.customerId;
  const query = useQuery({
    queryKey: ['sites', 'list', list.page, list.q, customerId],
    queryFn: () =>
      api.request(
        `/sites${queryString({ page: list.page, pageSize: PAGE_SIZE, q: list.q, customerId })}`,
        sitePageSchema,
      ),
  });
  return (
    <main className="page">
      <ListHeader
        title="Sites"
        addTo={`/sites/new${queryString({ customerId })}`}
        addLabel="Add site"
      />
      {customerId && (
        <p>
          Filtered by customer. <Link to="/sites">Show all</Link>
        </p>
      )}
      <SearchBox value={list.q} onChange={list.setQ} />
      {query.isPending && <p>Loading…</p>}
      {query.isError && <p className="text-danger font-semibold">{query.error.message}</p>}
      {query.data && (
        <>
          {query.data.items.length === 0 && <p>No sites found.</p>}
          <ul className="rows">
            {query.data.items.map((s) => (
              <li key={s.id}>
                <div className="flex flex-wrap items-baseline justify-between gap-x-4">
                  <Link to={`/sites/${s.id}`} className="text-lg">
                    {s.address}
                  </Link>
                  <Link to={`/jobs?siteId=${s.id}`}>Jobs</Link>
                </div>
                <div className="meta">{s.customerName}</div>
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

export function SiteForm() {
  const { id } = useParams();
  const [params] = useSearchParams();
  const { api } = useAuth();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [errors, setErrors] = useState<FieldErrors>({});

  const existing = useQuery({
    queryKey: ['sites', id],
    queryFn: () => api.request(`/sites/${id}`, siteSchema),
    enabled: !!id,
  });
  // The picker shows the first 100 customers by name; enough for a small firm.
  const customers = useQuery({
    queryKey: ['customers', 'options'],
    queryFn: () => api.request('/customers?pageSize=100', customerPageSchema),
  });

  const save = useMutation({
    mutationFn: (body: unknown) =>
      api.request(id ? `/sites/${id}` : '/sites', siteSchema, {
        method: id ? 'PATCH' : 'POST',
        body,
      }),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ['sites'] });
      void navigate('/sites');
    },
    onError: (e) => setErrors({ _form: e.message }),
  });

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const result = parseForm(
      createSiteBodySchema,
      Object.fromEntries(new FormData(e.currentTarget)),
    );
    setErrors(result.ok ? {} : result.errors);
    if (result.ok) save.mutate(result.data);
  }

  if ((id && existing.isPending) || customers.isPending)
    return <main className="page">Loading…</main>;
  const loadError = existing.error ?? customers.error;
  if (loadError) return <main className="page text-danger font-semibold">{loadError.message}</main>;
  if (!customers.data) return <main className="page">Loading…</main>;
  const s = existing.data;

  return (
    <main className="page">
      <h1>{id ? 'Edit site' : 'New site'}</h1>
      {customers.data.items.length === 0 && (
        <p>
          You need a customer first. <Link to="/customers/new">Add a customer</Link>
        </p>
      )}
      <form onSubmit={onSubmit} noValidate className="max-w-md">
        <Field label="Customer" error={errors.customerId}>
          <select name="customerId" defaultValue={s?.customerId ?? params.get('customerId') ?? ''}>
            <option value="">Choose…</option>
            {customers.data.items.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Address" error={errors.address}>
          <textarea name="address" rows={3} defaultValue={s?.address} />
        </Field>
        <Field label="Notes" error={errors.notes}>
          <textarea name="notes" rows={3} defaultValue={s?.notes ?? ''} />
        </Field>
        {errors._form && (
          <p role="alert" className="text-danger font-semibold">
            {errors._form}
          </p>
        )}
        <button disabled={save.isPending} className="btn-primary">
          Save
        </button>{' '}
        <Link to="/sites">Cancel</Link>
      </form>
    </main>
  );
}
