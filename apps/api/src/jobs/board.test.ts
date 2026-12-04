import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  customerSchema,
  jobBoardSchema,
  jobPageSchema,
  jobSchema,
  siteSchema,
  type JobStatus,
} from '@job-tracker/shared';
import { bearer, createTestApp, invite, login, registerFirm } from '../test/helpers';

let t: Awaited<ReturnType<typeof createTestApp>>;
beforeAll(async () => {
  t = await createTestApp();
});
afterAll(() => t.close());

const call = (
  method: 'GET' | 'POST' | 'PATCH' | 'PUT',
  url: string,
  token: string,
  payload?: Record<string, unknown>,
) => t.app.inject({ method, url, headers: bearer(token), payload });

/** A firm with an owner, an office user and two workers, plus a site to hang jobs on. */
async function setup(firmName = 'Board Builders') {
  const { session } = await registerFirm(t.app, firmName);
  const owner = session.accessToken;
  const tokenFor = async (role: 'office' | 'worker') => {
    const u = await invite(t.app, owner, role);
    const s = (await login(t.app, u.email, u.temporaryPassword)).session!;
    return { id: s.user.id, token: s.accessToken };
  };
  const office = await tokenFor('office');
  const w1 = await tokenFor('worker');
  const w2 = await tokenFor('worker');
  const customer = customerSchema.parse(
    (await call('POST', '/customers', owner, { name: 'Cust' })).json(),
  );
  const site = siteSchema.parse(
    (await call('POST', '/sites', owner, { customerId: customer.id, address: '1 High St' })).json(),
  );
  const makeJob = async (title: string, extra: Record<string, unknown> = {}, token = owner) =>
    jobSchema.parse(
      (await call('POST', '/jobs', token, { siteId: site.id, title, ...extra })).json(),
    );
  const assign = (jobId: string, userIds: string[], token = owner) =>
    call('PUT', `/jobs/${jobId}/assignees`, token, { userIds });
  return { session, owner, office, w1, w2, site, makeJob, assign };
}

describe('assignments', () => {
  it('assigns, replaces and clears assignees; they show on the job and the board', async () => {
    const s = await setup();
    const job = await s.makeJob('Fit kitchen');
    expect(job.assignees).toEqual([]);

    const both = jobSchema.parse((await s.assign(job.id, [s.w1.id, s.w2.id, s.w1.id])).json());
    expect(both.assignees.map((a) => a.id).sort()).toEqual([s.w1.id, s.w2.id].sort());

    const one = jobSchema.parse((await s.assign(job.id, [s.w2.id])).json());
    expect(one.assignees.map((a) => a.id)).toEqual([s.w2.id]);

    const board = jobBoardSchema.parse((await call('GET', '/jobs/board', s.owner)).json());
    const card = board.columns.find((c) => c.status === 'enquiry')?.items[0];
    expect(card?.assignees.map((a) => a.id)).toEqual([s.w2.id]);

    const cleared = jobSchema.parse((await s.assign(job.id, [])).json());
    expect(cleared.assignees).toEqual([]);
  });

  it('only office can assign, and only users from the same firm', async () => {
    const s = await setup('Firm A');
    const other = await setup('Firm B');
    const job = await s.makeJob('Job');

    expect((await s.assign(job.id, [s.w1.id], s.w1.token)).statusCode).toBe(403);
    expect((await s.assign(job.id, [s.w1.id], s.office.token)).statusCode).toBe(200);
    // A user from another tenant, or an unknown one, is rejected and nothing changes.
    expect((await s.assign(job.id, [other.w1.id])).statusCode).toBe(404);
    expect((await s.assign(job.id, [crypto.randomUUID()])).statusCode).toBe(404);
    expect((await s.assign(job.id, ['nope'])).statusCode).toBe(400);
    const after = jobSchema.parse((await call('GET', `/jobs/${job.id}`, s.owner)).json());
    expect(after.assignees.map((a) => a.id)).toEqual([s.w1.id]);
  });

  it('another firm cannot assign on, or see assignments of, this firm’s jobs', async () => {
    const a = await setup('Firm A');
    const b = await setup('Firm B');
    const job = await a.makeJob('A job');
    await a.assign(job.id, [a.w1.id]);
    expect((await b.assign(job.id, [b.w1.id])).statusCode).toBe(404);
    expect((await call('GET', `/jobs/${job.id}`, b.owner)).statusCode).toBe(404);
    const mine = jobPageSchema.parse(
      (await call('GET', `/jobs?assigneeId=${a.w1.id}`, b.owner)).json(),
    );
    expect(mine.total).toBe(0);
  });
});

describe('status changes', () => {
  it('office can move a job to any status, in any direction', async () => {
    const s = await setup();
    const job = await s.makeJob('Move me');
    for (const status of ['invoiced', 'enquiry', 'in_progress'] as JobStatus[]) {
      const res = await call('PATCH', `/jobs/${job.id}/status`, s.office.token, { status });
      expect(jobSchema.parse(res.json()).status).toBe(status);
    }
    expect(
      (await call('PATCH', `/jobs/${job.id}/status`, s.owner, { status: 'x' })).statusCode,
    ).toBe(400);
  });

  it('a worker can start and complete their own job, but nothing else', async () => {
    const s = await setup();
    const mine = await s.makeJob('Mine', { status: 'booked' });
    const theirs = await s.makeJob('Theirs', { status: 'booked' });
    await s.assign(mine.id, [s.w1.id]);
    await s.assign(theirs.id, [s.w2.id]);

    const set = (id: string, status: JobStatus) =>
      call('PATCH', `/jobs/${id}/status`, s.w1.token, { status });
    expect(jobSchema.parse((await set(mine.id, 'in_progress')).json()).status).toBe('in_progress');
    expect(jobSchema.parse((await set(mine.id, 'complete')).json()).status).toBe('complete');
    // Not a status workers may set, even on their own job.
    expect((await set(mine.id, 'invoiced')).statusCode).toBe(403);
    expect((await set(mine.id, 'enquiry')).statusCode).toBe(403);
    // Someone else's job and unassigned jobs look like they do not exist.
    expect((await set(theirs.id, 'in_progress')).statusCode).toBe(404);
    const unassigned = await s.makeJob('Nobody');
    expect((await set(unassigned.id, 'in_progress')).statusCode).toBe(404);
    const still = jobSchema.parse((await call('GET', `/jobs/${theirs.id}`, s.owner)).json());
    expect(still.status).toBe('booked');
  });
});

describe('worker visibility', () => {
  it('a worker lists, searches and opens only their assigned jobs', async () => {
    const s = await setup();
    const mine = await s.makeJob('Mine');
    const theirs = await s.makeJob('Theirs');
    await s.makeJob('Unassigned');
    await s.assign(mine.id, [s.w1.id]);
    await s.assign(theirs.id, [s.w2.id]);

    const list = jobPageSchema.parse((await call('GET', '/jobs', s.w1.token)).json());
    expect(list.items.map((j) => j.id)).toEqual([mine.id]);
    expect(list.total).toBe(1);
    // Asking for someone else's jobs, or searching their titles, does not widen the result.
    const spoof = jobPageSchema.parse(
      (await call('GET', `/jobs?assigneeId=${s.w2.id}`, s.w1.token)).json(),
    );
    expect(spoof.total).toBe(1);
    const search = jobPageSchema.parse((await call('GET', '/jobs?q=Theirs', s.w1.token)).json());
    expect(search.total).toBe(0);

    expect((await call('GET', `/jobs/${mine.id}`, s.w1.token)).statusCode).toBe(200);
    expect((await call('GET', `/jobs/${theirs.id}`, s.w1.token)).statusCode).toBe(404);
  });

  it('a worker with no assignments sees nothing, and cannot use office endpoints', async () => {
    const s = await setup();
    const job = await s.makeJob('Job');
    const list = jobPageSchema.parse((await call('GET', '/jobs', s.w1.token)).json());
    expect(list.total).toBe(0);
    expect((await call('GET', '/jobs/board', s.w1.token)).statusCode).toBe(403);
    expect(
      (await call('POST', '/jobs', s.w1.token, { siteId: s.site.id, title: 'X' })).statusCode,
    ).toBe(403);
    expect((await call('PATCH', `/jobs/${job.id}`, s.w1.token, { title: 'X' })).statusCode).toBe(
      403,
    );
  });

  it('unassigning removes a job from the worker’s view', async () => {
    const s = await setup();
    const job = await s.makeJob('Job');
    await s.assign(job.id, [s.w1.id]);
    expect((await call('GET', `/jobs/${job.id}`, s.w1.token)).statusCode).toBe(200);
    await s.assign(job.id, []);
    expect((await call('GET', `/jobs/${job.id}`, s.w1.token)).statusCode).toBe(404);
  });
});

describe('filters', () => {
  it('filters by status, assignee and date range', async () => {
    const s = await setup();
    const a = await s.makeJob('A', {
      status: 'booked',
      startDate: '2026-03-01',
      dueDate: '2026-03-05',
    });
    const b = await s.makeJob('B', {
      status: 'quoted',
      startDate: '2026-03-10',
      dueDate: '2026-03-12',
    });
    const c = await s.makeJob('C', { status: 'booked' }); // no dates
    const d = await s.makeJob('D', { dueDate: '2026-03-03' }); // due date only
    await s.assign(a.id, [s.w1.id]);
    await s.assign(c.id, [s.w1.id]);

    const ids = async (qs: string) =>
      jobPageSchema
        .parse((await call('GET', `/jobs${qs}`, s.owner)).json())
        .items.map((j) => j.id)
        .sort();
    expect(await ids('?status=booked')).toEqual([a.id, c.id].sort());
    expect(await ids(`?assigneeId=${s.w1.id}`)).toEqual([a.id, c.id].sort());
    expect(await ids(`?assigneeId=${s.w1.id}&status=booked`)).toEqual([a.id, c.id].sort());
    expect(await ids(`?assigneeId=${s.w2.id}`)).toEqual([]);
    // Overlap: a spans 1-5, d is the single day 3, b spans 10-12, c has no dates and never matches.
    expect(await ids('?from=2026-03-04&to=2026-03-09')).toEqual([a.id]);
    expect(await ids('?from=2026-03-03&to=2026-03-03')).toEqual([a.id, d.id].sort());
    expect(await ids('?from=2026-03-11')).toEqual([b.id]);
    expect(await ids('?to=2026-03-01')).toEqual([a.id]);
    expect((await call('GET', '/jobs?from=2026-03-09&to=2026-03-01', s.owner)).statusCode).toBe(
      400,
    );
    expect((await call('GET', '/jobs?status=nope', s.owner)).statusCode).toBe(400);
    expect((await call('GET', '/jobs?assigneeId=nope', s.owner)).statusCode).toBe(400);
  });

  it('“today” keeps booked and in-progress jobs that have started, including overdue ones', async () => {
    const s = await setup();
    const started = await s.makeJob('Started', {
      status: 'booked',
      startDate: '2026-06-01',
      dueDate: '2026-06-03',
    });
    const overdue = await s.makeJob('Overdue', {
      status: 'in_progress',
      startDate: '2026-05-01',
      dueDate: '2026-05-02',
    });
    const undated = await s.makeJob('Undated', { status: 'in_progress' });
    const future = await s.makeJob('Future', { status: 'booked', startDate: '2026-06-20' });
    const done = await s.makeJob('Done', { status: 'complete', startDate: '2026-06-01' });
    const enquiry = await s.makeJob('Enquiry', { status: 'enquiry', startDate: '2026-06-01' });
    const all = [started, overdue, undated, future, done, enquiry];
    for (const j of all) await s.assign(j.id, [s.w1.id]);

    const today = jobPageSchema.parse(
      (await call('GET', '/jobs?today=2026-06-02', s.w1.token)).json(),
    );
    expect(today.items.map((j) => j.id).sort()).toEqual(
      [started.id, overdue.id, undated.id].sort(),
    );
    // Without the filter the worker still sees every assigned job.
    const everything = jobPageSchema.parse((await call('GET', '/jobs', s.w1.token)).json());
    expect(everything.total).toBe(all.length);
  });
});

describe('board', () => {
  it('groups jobs into a column per status with totals, and applies filters', async () => {
    const s = await setup();
    const a = await s.makeJob('Alpha', { status: 'booked', dueDate: '2026-08-02' });
    const b = await s.makeJob('Beta', { status: 'booked', dueDate: '2026-08-01' });
    const c = await s.makeJob('Gamma', { status: 'booked' });
    const d = await s.makeJob('Delta', { status: 'invoiced' });
    await s.assign(a.id, [s.w1.id]);

    const board = jobBoardSchema.parse((await call('GET', '/jobs/board', s.owner)).json());
    expect(board.columns.map((col) => col.status)).toEqual([
      'enquiry',
      'quoted',
      'booked',
      'in_progress',
      'complete',
      'invoiced',
    ]);
    const booked = board.columns.find((col) => col.status === 'booked')!;
    // Earliest due date first, undated last.
    expect(booked.items.map((j) => j.id)).toEqual([b.id, a.id, c.id]);
    expect(booked.total).toBe(3);
    expect(board.columns.find((col) => col.status === 'invoiced')?.items.map((j) => j.id)).toEqual([
      d.id,
    ]);

    const mine = jobBoardSchema.parse(
      (await call('GET', `/jobs/board?assigneeId=${s.w1.id}`, s.office.token)).json(),
    );
    expect(mine.columns.flatMap((col) => col.items.map((j) => j.id))).toEqual([a.id]);
    const search = jobBoardSchema.parse((await call('GET', '/jobs/board?q=beta', s.owner)).json());
    expect(search.columns.flatMap((col) => col.items.map((j) => j.id))).toEqual([b.id]);
    const none = jobBoardSchema.parse(
      (await call('GET', `/jobs/board?assigneeId=${s.w2.id}`, s.owner)).json(),
    );
    expect(none.columns.every((col) => col.total === 0 && col.items.length === 0)).toBe(true);
  });

  it('never includes another firm’s jobs', async () => {
    const a = await setup('Firm A');
    const b = await setup('Firm B');
    const mine = await a.makeJob('Mine');
    await b.makeJob('Theirs');
    const board = jobBoardSchema.parse((await call('GET', '/jobs/board', a.owner)).json());
    expect(board.columns.flatMap((col) => col.items.map((j) => j.id))).toEqual([mine.id]);
  });
});
