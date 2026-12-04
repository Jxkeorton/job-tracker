import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  customerPageSchema,
  customerSchema,
  jobPageSchema,
  jobSchema,
  sitePageSchema,
  siteSchema,
} from '@job-tracker/shared';
import { bearer, createTestApp, invite, login, registerFirm } from './test/helpers';

let t: Awaited<ReturnType<typeof createTestApp>>;
beforeAll(async () => {
  t = await createTestApp();
});
afterAll(() => t.close());

type Session = Awaited<ReturnType<typeof registerFirm>>['session'];
const call = (
  method: 'GET' | 'POST' | 'PATCH' | 'DELETE',
  url: string,
  token: string,
  payload?: Record<string, unknown>,
) => t.app.inject({ method, url, headers: bearer(token), payload });

async function createChain(s: Session, label = 'x') {
  const customer = customerSchema.parse(
    (await call('POST', '/customers', s.accessToken, { name: `Cust ${label}` })).json(),
  );
  const site = siteSchema.parse(
    (
      await call('POST', '/sites', s.accessToken, {
        customerId: customer.id,
        address: `1 ${label} Street`,
      })
    ).json(),
  );
  const job = jobSchema.parse(
    (await call('POST', '/jobs', s.accessToken, { siteId: site.id, title: `Job ${label}` })).json(),
  );
  return { customer, site, job };
}

describe('customers', () => {
  it('creates, edits, lists and deletes; blank optional fields become null', async () => {
    const { session } = await registerFirm(t.app);
    const tok = session.accessToken;
    const created = await call('POST', '/customers', tok, {
      name: ' Jo Bloggs ',
      phone: '',
      email: 'JO@Example.test',
    });
    expect(created.statusCode).toBe(201);
    const c = customerSchema.parse(created.json());
    expect(c).toMatchObject({ name: 'Jo Bloggs', phone: null, email: 'jo@example.test' });

    const edited = await call('PATCH', `/customers/${c.id}`, tok, { phone: '0123', email: '' });
    expect(customerSchema.parse(edited.json())).toMatchObject({
      phone: '0123',
      email: null,
      name: 'Jo Bloggs',
    });

    const list = customerPageSchema.parse((await call('GET', '/customers', tok)).json());
    expect(list.total).toBe(1);

    expect((await call('DELETE', `/customers/${c.id}`, tok)).statusCode).toBe(200);
    expect((await call('GET', `/customers/${c.id}`, tok)).statusCode).toBe(404);
  });

  it('validates body, params and query', async () => {
    const { session } = await registerFirm(t.app);
    const tok = session.accessToken;
    expect((await call('POST', '/customers', tok, { name: '' })).statusCode).toBe(400);
    expect((await call('POST', '/customers', tok, { name: 'A', email: 'nope' })).statusCode).toBe(
      400,
    );
    expect((await call('PATCH', '/customers/not-a-uuid', tok, { name: 'A' })).statusCode).toBe(400);
    expect((await call('GET', '/customers?page=0', tok)).statusCode).toBe(400);
    expect((await call('GET', '/customers?pageSize=101', tok)).statusCode).toBe(400);
    const { customer } = await createChain(session);
    expect((await call('PATCH', `/customers/${customer.id}`, tok, {})).statusCode).toBe(400);
  });

  it('paginates and searches, treating % and _ literally', async () => {
    const { session } = await registerFirm(t.app);
    const tok = session.accessToken;
    for (const name of ['Alpha', 'Bravo', 'Charlie', '50%_off']) {
      await call('POST', '/customers', tok, { name });
    }
    const p1 = customerPageSchema.parse(
      (await call('GET', '/customers?pageSize=3&page=1', tok)).json(),
    );
    const p2 = customerPageSchema.parse(
      (await call('GET', '/customers?pageSize=3&page=2', tok)).json(),
    );
    expect(p1.total).toBe(4);
    expect(p1.items).toHaveLength(3);
    expect(p2.items).toHaveLength(1);
    expect(new Set([...p1.items, ...p2.items].map((c) => c.id)).size).toBe(4);

    const found = customerPageSchema.parse((await call('GET', '/customers?q=BRAV', tok)).json());
    expect(found.items.map((c) => c.name)).toEqual(['Bravo']);
    const literal = customerPageSchema.parse((await call('GET', '/customers?q=%25_', tok)).json());
    expect(literal.items.map((c) => c.name)).toEqual(['50%_off']);
  });

  it('refuses to delete a customer that still has sites', async () => {
    const { session } = await registerFirm(t.app);
    const { customer, site } = await createChain(session);
    expect(
      (await call('DELETE', `/customers/${customer.id}`, session.accessToken)).statusCode,
    ).toBe(409);
    expect((await call('GET', `/sites/${site.id}`, session.accessToken)).statusCode).toBe(200);
  });
});

describe('sites', () => {
  it('creates with the customer name, edits, filters by customer and searches', async () => {
    const { session } = await registerFirm(t.app);
    const tok = session.accessToken;
    const a = await createChain(session, 'a');
    const b = await createChain(session, 'b');
    expect(a.site.customerName).toBe('Cust a');

    const edited = siteSchema.parse(
      (
        await call('PATCH', `/sites/${a.site.id}`, tok, {
          customerId: b.customer.id,
          notes: 'Gate code 1234',
        })
      ).json(),
    );
    expect(edited).toMatchObject({ customerName: 'Cust b', notes: 'Gate code 1234' });

    const byCustomer = sitePageSchema.parse(
      (await call('GET', `/sites?customerId=${b.customer.id}`, tok)).json(),
    );
    expect(byCustomer.total).toBe(2);
    const search = sitePageSchema.parse((await call('GET', '/sites?q=1 a street', tok)).json());
    expect(search.items.map((s) => s.id)).toEqual([a.site.id]);
  });

  it('validates input', async () => {
    const { session } = await registerFirm(t.app);
    const tok = session.accessToken;
    expect((await call('POST', '/sites', tok, { address: '1 Road' })).statusCode).toBe(400);
    expect(
      (await call('POST', '/sites', tok, { customerId: crypto.randomUUID(), address: '' }))
        .statusCode,
    ).toBe(400);
    expect(
      (await call('POST', '/sites', tok, { customerId: crypto.randomUUID(), address: '1 Road' }))
        .statusCode,
    ).toBe(404);
  });
});

describe('jobs', () => {
  it('creates with defaults, edits, shows detail and lists newest first', async () => {
    const { session } = await registerFirm(t.app);
    const tok = session.accessToken;
    const { site, job } = await createChain(session, 'a');
    expect(job).toMatchObject({
      status: 'enquiry',
      siteAddress: site.address,
      customerName: 'Cust a',
      createdBy: session.user.id,
      startDate: null,
    });

    const edited = jobSchema.parse(
      (
        await call('PATCH', `/jobs/${job.id}`, tok, {
          status: 'booked',
          startDate: '2026-12-01',
          dueDate: '2026-12-05',
        })
      ).json(),
    );
    expect(edited).toMatchObject({
      status: 'booked',
      startDate: '2026-12-01',
      dueDate: '2026-12-05',
    });
    expect(edited.updatedAt >= job.updatedAt).toBe(true);

    const detail = jobSchema.parse((await call('GET', `/jobs/${job.id}`, tok)).json());
    expect(detail.id).toBe(job.id);

    const second = await createChain(session, 'b');
    const list = jobPageSchema.parse((await call('GET', '/jobs', tok)).json());
    expect(list.items.map((j) => j.id)).toEqual([second.job.id, job.id]);
    const bySite = jobPageSchema.parse((await call('GET', `/jobs?siteId=${site.id}`, tok)).json());
    expect(bySite.items.map((j) => j.id)).toEqual([job.id]);
    const search = jobPageSchema.parse((await call('GET', '/jobs?q=job b', tok)).json());
    expect(search.items.map((j) => j.id)).toEqual([second.job.id]);
  });

  it('validates status, dates and the merged date order on edit', async () => {
    const { session } = await registerFirm(t.app);
    const tok = session.accessToken;
    const { site, job } = await createChain(session);
    expect(
      (await call('POST', '/jobs', tok, { siteId: site.id, title: 'T', status: 'nope' }))
        .statusCode,
    ).toBe(400);
    expect(
      (await call('POST', '/jobs', tok, { siteId: site.id, title: 'T', startDate: '2026-02-30' }))
        .statusCode,
    ).toBe(400);
    expect(
      (
        await call('POST', '/jobs', tok, {
          siteId: site.id,
          title: 'T',
          startDate: '2026-05-02',
          dueDate: '2026-05-01',
        })
      ).statusCode,
    ).toBe(400);

    await call('PATCH', `/jobs/${job.id}`, tok, { startDate: '2026-05-10' });
    const bad = await call('PATCH', `/jobs/${job.id}`, tok, { dueDate: '2026-05-01' });
    expect(bad.statusCode).toBe(400);
    expect(bad.json().error.message).toMatch(/Due date/);
  });
});

describe('roles', () => {
  it('office can use every endpoint; worker gets 403 on all of them', async () => {
    const { session } = await registerFirm(t.app);
    const office = await invite(t.app, session.accessToken, 'office');
    const worker = await invite(t.app, session.accessToken, 'worker');
    const officeTok = (await login(t.app, office.email, office.temporaryPassword)).session!
      .accessToken;
    const workerTok = (await login(t.app, worker.email, worker.temporaryPassword)).session!
      .accessToken;
    const { customer, site, job } = await createChain(session);

    expect((await call('GET', '/customers', officeTok)).statusCode).toBe(200);
    expect((await call('GET', `/jobs/${job.id}`, officeTok)).statusCode).toBe(200);
    expect((await call('POST', '/customers', officeTok, { name: 'By office' })).statusCode).toBe(
      201,
    );

    const calls: [Parameters<typeof call>[0], string, Record<string, unknown>?][] = [
      ['GET', '/customers'],
      ['POST', '/customers', { name: 'X' }],
      ['GET', `/customers/${customer.id}`],
      ['PATCH', `/customers/${customer.id}`, { name: 'X' }],
      ['DELETE', `/customers/${customer.id}`],
      ['GET', '/sites'],
      ['POST', '/sites', { customerId: customer.id, address: 'X' }],
      ['GET', `/sites/${site.id}`],
      ['PATCH', `/sites/${site.id}`, { address: 'X' }],
      ['GET', '/jobs'],
      ['POST', '/jobs', { siteId: site.id, title: 'X' }],
      ['GET', `/jobs/${job.id}`],
      ['PATCH', `/jobs/${job.id}`, { title: 'X' }],
    ];
    // Jobs reads are open to workers (scoped to their own jobs); see jobs-board.test.ts.
    for (const [method, url, body] of calls) {
      if (method === 'GET' && url.startsWith('/jobs')) continue;
      expect((await call(method, url, workerTok, body)).statusCode, `${method} ${url}`).toBe(403);
    }
    for (const [method, url, body] of calls) {
      expect(
        (await t.app.inject({ method, url, payload: body })).statusCode,
        `${method} ${url}`,
      ).toBe(401);
    }
  });
});

describe('cross-tenant isolation', () => {
  it('tenant A cannot read, list, edit or delete tenant B’s data', async () => {
    const a = await registerFirm(t.app, 'Firm A');
    const b = await registerFirm(t.app, 'Firm B');
    const atok = a.session.accessToken;
    const mine = await createChain(a.session, 'mine');
    const theirs = await createChain(b.session, 'theirs');

    for (const url of [
      `/customers/${theirs.customer.id}`,
      `/sites/${theirs.site.id}`,
      `/jobs/${theirs.job.id}`,
    ]) {
      expect((await call('GET', url, atok)).statusCode, url).toBe(404);
    }

    expect(
      (await call('PATCH', `/customers/${theirs.customer.id}`, atok, { name: 'hijack' }))
        .statusCode,
    ).toBe(404);
    expect(
      (await call('PATCH', `/sites/${theirs.site.id}`, atok, { address: 'hijack' })).statusCode,
    ).toBe(404);
    expect(
      (await call('PATCH', `/jobs/${theirs.job.id}`, atok, { title: 'hijack' })).statusCode,
    ).toBe(404);
    expect((await call('DELETE', `/customers/${theirs.customer.id}`, atok)).statusCode).toBe(404);

    const customers = customerPageSchema.parse((await call('GET', '/customers', atok)).json());
    const sites = sitePageSchema.parse((await call('GET', '/sites', atok)).json());
    const jobs = jobPageSchema.parse((await call('GET', '/jobs', atok)).json());
    expect(customers.items.map((c) => c.id)).toEqual([mine.customer.id]);
    expect(sites.items.map((s) => s.id)).toEqual([mine.site.id]);
    expect(jobs.items.map((j) => j.id)).toEqual([mine.job.id]);
    expect((await call('GET', `/sites?q=theirs`, atok).then((r) => r.json())).total).toBe(0);
    expect(
      (await call('GET', `/sites?customerId=${theirs.customer.id}`, atok).then((r) => r.json()))
        .total,
    ).toBe(0);

    const untouched = customerSchema.parse(
      (await call('GET', `/customers/${theirs.customer.id}`, b.session.accessToken)).json(),
    );
    expect(untouched.name).toBe('Cust theirs');
  });

  it('cannot attach own records to another tenant’s customer or site', async () => {
    const a = await registerFirm(t.app, 'Firm A');
    const b = await registerFirm(t.app, 'Firm B');
    const atok = a.session.accessToken;
    const mine = await createChain(a.session, 'mine');
    const theirs = await createChain(b.session, 'theirs');

    expect(
      (await call('POST', '/sites', atok, { customerId: theirs.customer.id, address: 'Leak' }))
        .statusCode,
    ).toBe(404);
    expect(
      (await call('PATCH', `/sites/${mine.site.id}`, atok, { customerId: theirs.customer.id }))
        .statusCode,
    ).toBe(404);
    expect(
      (await call('POST', '/jobs', atok, { siteId: theirs.site.id, title: 'Leak' })).statusCode,
    ).toBe(404);
    expect(
      (await call('PATCH', `/jobs/${mine.job.id}`, atok, { siteId: theirs.site.id })).statusCode,
    ).toBe(404);

    const stillMine = jobSchema.parse((await call('GET', `/jobs/${mine.job.id}`, atok)).json());
    expect(stillMine.siteId).toBe(mine.site.id);
  });

  it('a tenantId in the body is ignored', async () => {
    const a = await registerFirm(t.app, 'Firm A');
    const b = await registerFirm(t.app, 'Firm B');
    const res = await call('POST', '/customers', a.session.accessToken, {
      name: 'Sneaky',
      tenantId: b.session.user.tenantId,
    });
    expect(res.statusCode).toBe(201);
    const bList = customerPageSchema.parse(
      (await call('GET', '/customers', b.session.accessToken)).json(),
    );
    expect(bList.total).toBe(0);
  });
});
