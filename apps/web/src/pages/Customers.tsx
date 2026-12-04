import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  createCustomerBodySchema,
  customerPageSchema,
  customerSchema,
  deletedResponseSchema,
} from '@job-tracker/shared';
import { useAuth } from '../auth/AuthContext';
import { Field, ListHeader, Pager, SearchBox } from '../components/ui';
import { parseForm, queryString, type FieldErrors } from '../lib/forms';
import { useListParams } from '../lib/useListParams';

const PAGE_SIZE = 20;

export function CustomerList() {
  const { api } = useAuth();
  const list = useListParams();
  const query = useQuery({
    queryKey: ['customers', 'list', list.page, list.q],
    queryFn: () =>
      api.request(
        `/customers${queryString({ page: list.page, pageSize: PAGE_SIZE, q: list.q })}`,
        customerPageSchema,
      ),
  });
  return (
    <main className="page">
      <ListHeader title="Customers" addTo="/customers/new" addLabel="Add customer" />
      <SearchBox value={list.q} onChange={list.setQ} />
      {query.isPending && <p>Loading…</p>}
      {query.isError && <p className="text-danger font-semibold">{query.error.message}</p>}
      {query.data && (
        <>
          {query.data.items.length === 0 && <p>No customers found.</p>}
          <ul className="rows">
            {query.data.items.map((c) => (
              <li key={c.id}>
                <div className="flex flex-wrap items-baseline justify-between gap-x-4">
                  <Link to={`/customers/${c.id}`} className="text-lg">
                    {c.name}
                  </Link>
                  <Link to={`/sites?customerId=${c.id}`}>Sites</Link>
                </div>
                <div className="meta">
                  {[c.phone, c.email].filter(Boolean).join(' · ') || 'No contact details'}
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

export function CustomerForm() {
  const { id } = useParams();
  const { api } = useAuth();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [errors, setErrors] = useState<FieldErrors>({});

  const existing = useQuery({
    queryKey: ['customers', id],
    queryFn: () => api.request(`/customers/${id}`, customerSchema),
    enabled: !!id,
  });

  const save = useMutation({
    mutationFn: (body: unknown) =>
      api.request(id ? `/customers/${id}` : '/customers', customerSchema, {
        method: id ? 'PATCH' : 'POST',
        body,
      }),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ['customers'] });
      void navigate('/customers');
    },
    onError: (e) => setErrors({ _form: e.message }),
  });

  const remove = useMutation({
    mutationFn: () => api.request(`/customers/${id}`, deletedResponseSchema, { method: 'DELETE' }),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ['customers'] });
      void navigate('/customers');
    },
    onError: (e) => setErrors({ _form: e.message }),
  });

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const result = parseForm(
      createCustomerBodySchema,
      Object.fromEntries(new FormData(e.currentTarget)),
    );
    setErrors(result.ok ? {} : result.errors);
    if (result.ok) save.mutate(result.data);
  }

  if (id && existing.isPending) return <main className="page">Loading…</main>;
  if (id && existing.isError)
    return <main className="page text-danger font-semibold">{existing.error.message}</main>;
  const c = existing.data;

  return (
    <main className="page">
      <h1>{id ? 'Edit customer' : 'New customer'}</h1>
      <form onSubmit={onSubmit} noValidate className="max-w-md">
        <Field label="Name" error={errors.name}>
          <input name="name" defaultValue={c?.name} />
        </Field>
        <Field label="Phone" error={errors.phone}>
          <input name="phone" type="tel" defaultValue={c?.phone ?? ''} />
        </Field>
        <Field label="Email" error={errors.email}>
          <input name="email" type="email" defaultValue={c?.email ?? ''} />
        </Field>
        {errors._form && (
          <p role="alert" className="text-danger font-semibold">
            {errors._form}
          </p>
        )}
        <button disabled={save.isPending} className="btn-primary">
          Save
        </button>{' '}
        <Link to="/customers" className="ml-3">
          Cancel
        </Link>
        {id && (
          <p className="mt-8 border-t border-line pt-4">
            <button
              type="button"
              className="btn-danger"
              disabled={remove.isPending}
              onClick={() => window.confirm('Delete this customer?') && remove.mutate()}
            >
              Delete customer
            </button>
          </p>
        )}
      </form>
    </main>
  );
}
