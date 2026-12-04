import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  customerSchema,
  jobNoteListSchema,
  jobNoteSchema,
  jobPhotoListSchema,
  jobPhotoSchema,
  jobSchema,
  photoUploadUrlSchema,
  siteSchema,
} from '@job-tracker/shared';
import { bearer, createTestApp, invite, login, registerFirm } from './test/helpers';

let t: Awaited<ReturnType<typeof createTestApp>>;
beforeAll(async () => {
  t = await createTestApp();
});
afterAll(() => t.close());

const call = (
  method: 'GET' | 'POST',
  url: string,
  token: string,
  payload?: Record<string, unknown>,
) => t.app.inject({ method, url, headers: bearer(token), payload });

async function setup(firmName = 'Notes Builders') {
  const { session } = await registerFirm(t.app, firmName);
  const owner = session.accessToken;
  const tokenFor = async (role: 'office' | 'worker') => {
    const u = await invite(t.app, owner, role);
    const s = (await login(t.app, u.email, u.temporaryPassword)).session!;
    return { id: s.user.id, token: s.accessToken };
  };
  const worker = await tokenFor('worker');
  const otherWorker = await tokenFor('worker');
  const office = await tokenFor('office');
  const customer = customerSchema.parse(
    (await call('POST', '/customers', owner, { name: 'Cust' })).json(),
  );
  const site = siteSchema.parse(
    (await call('POST', '/sites', owner, { customerId: customer.id, address: '1 High St' })).json(),
  );
  const job = jobSchema.parse(
    (await call('POST', '/jobs', owner, { siteId: site.id, title: 'Loft' })).json(),
  );
  await t.app.inject({
    method: 'PUT',
    url: `/jobs/${job.id}/assignees`,
    headers: bearer(owner),
    payload: { userIds: [worker.id] },
  });
  return { tenantId: session.user.tenantId, owner, office, worker, otherWorker, job };
}

/** Runs the two-step upload the way the browser does and returns the confirm response. */
async function addPhoto(
  token: string,
  jobId: string,
  opts: { size?: number; contentType?: string; caption?: string } = {},
) {
  const size = opts.size ?? 4000;
  const contentType = opts.contentType ?? 'image/jpeg';
  const urlRes = await call('POST', `/jobs/${jobId}/photos/upload-url`, token, {
    contentType,
    size,
  });
  const { storageKey } = photoUploadUrlSchema.parse(urlRes.json());
  t.fake.put(storageKey, size, contentType);
  return call('POST', `/jobs/${jobId}/photos`, token, { storageKey, caption: opts.caption });
}

describe('job notes', () => {
  it('lets office and an assigned worker add notes; lists newest first with author names', async () => {
    const s = await setup();
    const a = await call('POST', `/jobs/${s.job.id}/notes`, s.worker.token, { body: 'Arrived' });
    expect(a.statusCode).toBe(201);
    expect(jobNoteSchema.parse(a.json()).authorName).toBe('A worker');
    await call('POST', `/jobs/${s.job.id}/notes`, s.office.token, { body: 'Ordered timber' });

    const list = jobNoteListSchema.parse(
      (await call('GET', `/jobs/${s.job.id}/notes`, s.owner)).json(),
    );
    expect(list.items.map((n) => n.body)).toEqual(['Ordered timber', 'Arrived']);
  });

  it('rejects blank notes', async () => {
    const s = await setup();
    const res = await call('POST', `/jobs/${s.job.id}/notes`, s.owner, { body: '   ' });
    expect(res.statusCode).toBe(400);
  });

  it('hides a job from workers who are not assigned (404 on read and write)', async () => {
    const s = await setup();
    await call('POST', `/jobs/${s.job.id}/notes`, s.owner, { body: 'Secret' });
    expect((await call('GET', `/jobs/${s.job.id}/notes`, s.otherWorker.token)).statusCode).toBe(
      404,
    );
    const post = await call('POST', `/jobs/${s.job.id}/notes`, s.otherWorker.token, { body: 'x' });
    expect(post.statusCode).toBe(404);
  });

  it('is isolated between tenants', async () => {
    const a = await setup('Firm A');
    const b = await setup('Firm B');
    expect((await call('GET', `/jobs/${a.job.id}/notes`, b.owner)).statusCode).toBe(404);
    expect(
      (await call('POST', `/jobs/${a.job.id}/notes`, b.owner, { body: 'hi' })).statusCode,
    ).toBe(404);
  });

  it('requires authentication', async () => {
    const s = await setup();
    const res = await t.app.inject({ method: 'GET', url: `/jobs/${s.job.id}/notes` });
    expect(res.statusCode).toBe(401);
  });
});

describe('job photos', () => {
  it('runs the upload-url then confirm flow and lists photos with download URLs', async () => {
    const s = await setup();
    const res = await addPhoto(s.worker.token, s.job.id, { caption: 'Before' });
    expect(res.statusCode).toBe(201);
    const photo = jobPhotoSchema.parse(res.json());
    expect(photo.caption).toBe('Before');
    expect(photo.url).toContain(`${s.tenantId}/jobs/${s.job.id}/`);

    const list = jobPhotoListSchema.parse(
      (await call('GET', `/jobs/${s.job.id}/photos`, s.office.token)).json(),
    );
    expect(list.items.map((p) => p.id)).toEqual([photo.id]);
  });

  it('scopes issued keys to the tenant and job', async () => {
    const s = await setup();
    const res = await call('POST', `/jobs/${s.job.id}/photos/upload-url`, s.owner, {
      contentType: 'image/png',
      size: 100,
    });
    const { storageKey } = photoUploadUrlSchema.parse(res.json());
    expect(storageKey).toMatch(new RegExp(`^${s.tenantId}/jobs/${s.job.id}/[0-9a-f-]{36}\\.png$`));
  });

  it('rejects bad content types and oversized files', async () => {
    const s = await setup();
    const url = `/jobs/${s.job.id}/photos/upload-url`;
    expect(
      (await call('POST', url, s.owner, { contentType: 'text/html', size: 10 })).statusCode,
    ).toBe(400);
    expect(
      (await call('POST', url, s.owner, { contentType: 'image/jpeg', size: 6 * 1024 * 1024 }))
        .statusCode,
    ).toBe(400);
  });

  it('refuses to confirm an upload that never happened', async () => {
    const s = await setup();
    const { storageKey } = photoUploadUrlSchema.parse(
      (
        await call('POST', `/jobs/${s.job.id}/photos/upload-url`, s.owner, {
          contentType: 'image/jpeg',
          size: 100,
        })
      ).json(),
    );
    const res = await call('POST', `/jobs/${s.job.id}/photos`, s.owner, { storageKey });
    expect(res.statusCode).toBe(400);
  });

  it('refuses keys outside this tenant and job, and does not touch the object', async () => {
    const a = await setup('Firm A');
    const b = await setup('Firm B');
    const aKey = photoUploadUrlSchema.parse(
      (
        await call('POST', `/jobs/${a.job.id}/photos/upload-url`, a.owner, {
          contentType: 'image/jpeg',
          size: 100,
        })
      ).json(),
    ).storageKey;
    t.fake.put(aKey);
    // Tenant B tries to claim tenant A's object for its own job.
    const res = await call('POST', `/jobs/${b.job.id}/photos`, b.owner, { storageKey: aKey });
    expect(res.statusCode).toBe(400);
    expect(t.fake.objects.has(aKey)).toBe(true);
    // And to read A's job photos.
    expect((await call('GET', `/jobs/${a.job.id}/photos`, b.owner)).statusCode).toBe(404);
    expect(
      (
        await call('POST', `/jobs/${a.job.id}/photos/upload-url`, b.owner, {
          contentType: 'image/jpeg',
          size: 100,
        })
      ).statusCode,
    ).toBe(404);
    // A key that merely contains path tricks is rejected too.
    const trick = await call('POST', `/jobs/${b.job.id}/photos`, b.owner, {
      storageKey: `${b.tenantId}/jobs/${b.job.id}/../../${aKey}`,
    });
    expect(trick.statusCode).toBe(400);
  });

  it('rejects a second confirm for the same key', async () => {
    const s = await setup();
    const first = jobPhotoSchema.parse((await addPhoto(s.owner, s.job.id)).json());
    const list = jobPhotoListSchema.parse(
      (await call('GET', `/jobs/${s.job.id}/photos`, s.owner)).json(),
    );
    expect(list.items).toHaveLength(1);
    const key = [...t.fake.objects.keys()].find((k) => k.includes(s.job.id))!;
    const again = await call('POST', `/jobs/${s.job.id}/photos`, s.owner, { storageKey: key });
    expect(again.statusCode).toBe(409);
    expect(first.id).toBeTruthy();
  });

  it('deletes and rejects an uploaded object that is not an acceptable image', async () => {
    const s = await setup();
    const res = await addPhoto(s.owner, s.job.id, { contentType: 'image/jpeg' });
    expect(res.statusCode).toBe(201);
    const { storageKey } = photoUploadUrlSchema.parse(
      (
        await call('POST', `/jobs/${s.job.id}/photos/upload-url`, s.owner, {
          contentType: 'image/jpeg',
          size: 100,
        })
      ).json(),
    );
    t.fake.put(storageKey, 100, 'text/html'); // the browser lied about the type
    const bad = await call('POST', `/jobs/${s.job.id}/photos`, s.owner, { storageKey });
    expect(bad.statusCode).toBe(400);
    expect(t.fake.objects.has(storageKey)).toBe(false);
  });

  it('limits workers to their own jobs', async () => {
    const s = await setup();
    expect((await addPhoto(s.worker.token, s.job.id)).statusCode).toBe(201);
    expect((await call('GET', `/jobs/${s.job.id}/photos`, s.otherWorker.token)).statusCode).toBe(
      404,
    );
    const up = await call('POST', `/jobs/${s.job.id}/photos/upload-url`, s.otherWorker.token, {
      contentType: 'image/jpeg',
      size: 100,
    });
    expect(up.statusCode).toBe(404);
  });
});
