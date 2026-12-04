import { describe, expect, it } from 'vitest';
import {
  createCustomerBodySchema,
  createJobBodySchema,
  createSiteBodySchema,
  jobBoardQuerySchema,
  jobListQuerySchema,
  jobStatusBodySchema,
  listQuerySchema,
  setAssigneesBodySchema,
  updateCustomerBodySchema,
  updateJobBodySchema,
} from './index';

const id = '3f2b1c9e-8a4d-4e6b-9c1a-2d5f7e8a9b0c';

describe('customer schemas', () => {
  it('trims, lowercases email and turns blanks into null', () => {
    expect(createCustomerBodySchema.parse({ name: ' A ', phone: ' ', email: ' X@Y.COM ' })).toEqual(
      {
        name: 'A',
        phone: null,
        email: 'x@y.com',
      },
    );
    expect(createCustomerBodySchema.parse({ name: 'A', email: '' }).email).toBeNull();
  });

  it('requires a name and a valid email', () => {
    expect(createCustomerBodySchema.safeParse({ name: '  ' }).success).toBe(false);
    expect(createCustomerBodySchema.safeParse({ name: 'A', email: 'nope' }).success).toBe(false);
  });

  it('an edit may omit fields but not be empty', () => {
    expect(updateCustomerBodySchema.safeParse({ phone: '1' }).success).toBe(true);
    expect(updateCustomerBodySchema.safeParse({}).success).toBe(false);
  });
});

describe('site schema', () => {
  it('needs a customer id and an address', () => {
    expect(createSiteBodySchema.safeParse({ customerId: id, address: '1 Road' }).success).toBe(
      true,
    );
    expect(createSiteBodySchema.safeParse({ customerId: '', address: '1 Road' }).success).toBe(
      false,
    );
    expect(createSiteBodySchema.safeParse({ customerId: id, address: '' }).success).toBe(false);
  });
});

describe('job schemas', () => {
  it('defaults status to enquiry and accepts blank dates', () => {
    const job = createJobBodySchema.parse({
      siteId: id,
      title: 'Roof',
      startDate: '',
      dueDate: '',
    });
    expect(job).toMatchObject({ status: 'enquiry', startDate: null, dueDate: null });
  });

  it('rejects unknown status, impossible dates and due before start', () => {
    const base = { siteId: id, title: 'Roof' };
    expect(createJobBodySchema.safeParse({ ...base, status: 'done' }).success).toBe(false);
    expect(createJobBodySchema.safeParse({ ...base, startDate: '2026-02-30' }).success).toBe(false);
    const r = createJobBodySchema.safeParse({
      ...base,
      startDate: '2026-03-02',
      dueDate: '2026-03-01',
    });
    expect(r.success).toBe(false);
    expect(r.error?.issues[0]?.path).toEqual(['dueDate']);
  });

  it('an edit checks date order only when both dates are sent', () => {
    expect(updateJobBodySchema.safeParse({ dueDate: '2026-03-01' }).success).toBe(true);
    expect(
      updateJobBodySchema.safeParse({ startDate: '2026-03-02', dueDate: '2026-03-01' }).success,
    ).toBe(false);
    expect(updateJobBodySchema.safeParse({}).success).toBe(false);
  });
});

describe('listQuerySchema', () => {
  it('coerces strings and applies defaults', () => {
    expect(listQuerySchema.parse({})).toEqual({ page: 1, pageSize: 20 });
    expect(listQuerySchema.parse({ page: '2', pageSize: '50', q: ' bob ' })).toEqual({
      page: 2,
      pageSize: 50,
      q: 'bob',
    });
  });
  it('rejects out-of-range values', () => {
    expect(listQuerySchema.safeParse({ page: '0' }).success).toBe(false);
    expect(listQuerySchema.safeParse({ pageSize: '101' }).success).toBe(false);
  });
});

describe('job board schemas', () => {
  it('validates filters and date ranges', () => {
    expect(
      jobListQuerySchema.parse({ status: 'booked', from: '2026-01-01', to: '2026-01-02' }),
    ).toMatchObject({
      status: 'booked',
      page: 1,
    });
    expect(jobListQuerySchema.safeParse({ from: '2026-02-01', to: '2026-01-01' }).success).toBe(
      false,
    );
    expect(jobListQuerySchema.safeParse({ assigneeId: 'nope' }).success).toBe(false);
    expect(jobBoardQuerySchema.safeParse({ from: '2026-02-01', to: '2026-01-01' }).success).toBe(
      false,
    );
    // The board has no status filter or paging; unknown keys are dropped.
    expect(jobBoardQuerySchema.parse({ status: 'booked', page: '3' })).toEqual({});
  });

  it('de-duplicates assignees and rejects bad ids', () => {
    const id = '0b7e3b4e-2f2f-4c1e-9a53-5c5d6f9b1a11';
    expect(setAssigneesBodySchema.parse({ userIds: [id, id] }).userIds).toEqual([id]);
    expect(setAssigneesBodySchema.parse({ userIds: [] }).userIds).toEqual([]);
    expect(setAssigneesBodySchema.safeParse({ userIds: ['x'] }).success).toBe(false);
    expect(jobStatusBodySchema.safeParse({ status: 'done' }).success).toBe(false);
  });
});
