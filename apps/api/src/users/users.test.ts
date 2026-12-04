import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { userListResponseSchema } from '@job-tracker/shared';
import { users } from '../db/schema';
import { scoped } from '../db/scoped';
import { bearer, createTestApp, invite, login, registerFirm } from '../test/helpers';

let t: Awaited<ReturnType<typeof createTestApp>>;
beforeAll(async () => {
  t = await createTestApp();
});
afterAll(() => t.close());

const get = (url: string, token: string) => t.app.inject({ url, headers: bearer(token) });
const post = (url: string, token: string, payload: Record<string, unknown>) =>
  t.app.inject({ method: 'POST', url, headers: bearer(token), payload });

describe('invite and list', () => {
  it('owner invites a colleague who can then log in to the same tenant', async () => {
    const { session } = await registerFirm(t.app);
    const invited = await invite(t.app, session.accessToken, 'worker');
    expect(invited.user.tenantId).toBe(session.user.tenantId);
    expect(invited.user.role).toBe('worker');

    const { res, session: theirs } = await login(t.app, invited.email, invited.temporaryPassword);
    expect(res.statusCode).toBe(200);
    expect(theirs?.user.tenantId).toBe(session.user.tenantId);

    const list = userListResponseSchema.parse((await get('/users', session.accessToken)).json());
    expect(list.users.map((u) => u.email).sort()).toEqual(
      [invited.email, ...list.users.filter((u) => u.role === 'owner').map((u) => u.email)].sort(),
    );
  });

  it('rejects a duplicate email and an owner role', async () => {
    const { session } = await registerFirm(t.app);
    const invited = await invite(t.app, session.accessToken, 'office');
    const dup = await post('/users/invite', session.accessToken, {
      name: 'Dup',
      email: invited.email,
      role: 'worker',
    });
    expect(dup.statusCode).toBe(409);
    const owner = await post('/users/invite', session.accessToken, {
      name: 'Boss',
      email: 'boss@example.test',
      role: 'owner',
    });
    expect(owner.statusCode).toBe(400);
  });
});

describe('roles', () => {
  it('office can list and invite; worker gets 403 on both', async () => {
    const { session } = await registerFirm(t.app);
    const office = await invite(t.app, session.accessToken, 'office');
    const worker = await invite(t.app, session.accessToken, 'worker');
    const officeToken = (await login(t.app, office.email, office.temporaryPassword)).session!;
    const workerToken = (await login(t.app, worker.email, worker.temporaryPassword)).session!;

    expect((await get('/users', officeToken.accessToken)).statusCode).toBe(200);
    expect((await invite(t.app, officeToken.accessToken, 'worker')).user.role).toBe('worker');

    expect((await get('/users', workerToken.accessToken)).statusCode).toBe(403);
    const inv = await post('/users/invite', workerToken.accessToken, {
      name: 'N',
      email: 'n@example.test',
      role: 'worker',
    });
    expect(inv.statusCode).toBe(403);
  });
});

describe('cross-tenant isolation', () => {
  it("tenant A never sees tenant B's users through the API", async () => {
    const a = await registerFirm(t.app, 'Firm A');
    const b = await registerFirm(t.app, 'Firm B');
    const bWorker = await invite(t.app, b.session.accessToken, 'worker');

    const aList = userListResponseSchema.parse((await get('/users', a.session.accessToken)).json());
    expect(aList.users).toHaveLength(1);
    expect(aList.users.every((u) => u.tenantId === a.session.user.tenantId)).toBe(true);
    expect(aList.users.some((u) => u.id === bWorker.user.id)).toBe(false);

    const bList = userListResponseSchema.parse((await get('/users', b.session.accessToken)).json());
    expect(bList.users).toHaveLength(2);
    expect(bList.users.every((u) => u.tenantId === b.session.user.tenantId)).toBe(true);
  });

  it("an invite by A always lands in A's tenant, even if the body names B's tenant", async () => {
    const a = await registerFirm(t.app, 'Firm A');
    const b = await registerFirm(t.app, 'Firm B');
    const res = await post('/users/invite', a.session.accessToken, {
      name: 'Sneaky',
      email: 'sneaky@example.test',
      role: 'worker',
      tenantId: b.session.user.tenantId,
    });
    expect(res.statusCode).toBe(201);
    expect(res.json().user.tenantId).toBe(a.session.user.tenantId);
  });

  it('the scoped helper cannot read, update or delete another tenant’s rows', async () => {
    const a = await registerFirm(t.app, 'Firm A');
    const b = await registerFirm(t.app, 'Firm B');
    const asA = scoped(t.db, a.session.user.tenantId);
    const bUserId = b.session.user.id;

    const read = await asA.select(users, { where: eq(users.id, bUserId) });
    expect(read).toEqual([]);

    await asA.update(users, { name: 'hijacked' }, eq(users.id, bUserId));
    await asA.delete(users, eq(users.id, bUserId));

    const [still] = await scoped(t.db, b.session.user.tenantId).select(users, {
      where: eq(users.id, bUserId),
    });
    expect(still?.name).toBe('Owner');
  });

  it('a token for A cannot be repurposed with B’s tenant id', async () => {
    const a = await registerFirm(t.app, 'Firm A');
    const forged = a.session.accessToken.split('.');
    forged[1] = Buffer.from(
      JSON.stringify({ sub: a.session.user.id, tid: crypto.randomUUID(), role: 'owner' }),
    ).toString('base64url');
    const res = await get('/users', forged.join('.'));
    expect(res.statusCode).toBe(401);
  });
});
