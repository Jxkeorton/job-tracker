import { randomUUID } from 'node:crypto';
import { desc, eq, inArray } from 'drizzle-orm';
import {
  PHOTO_CONTENT_TYPES,
  PHOTO_MAX_BYTES,
  type ConfirmPhotoBody,
  type JobPhoto,
  type JobPhotoList,
  type PhotoUploadUrl,
  type PhotoUploadUrlBody,
} from '@job-tracker/shared';
import { jobPhotos, users } from '../db/schema';
import { scoped, type Db } from '../db/scoped';
import { badRequest, conflict } from '../errors';
import type { JobService, Viewer } from '../jobs/service';
import type { Storage } from '../storage';

const PHOTO_LIST_LIMIT = 500;
const EXTENSIONS: Record<(typeof PHOTO_CONTENT_TYPES)[number], string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

const keyPrefix = (tenantId: string, jobId: string) => `${tenantId}/jobs/${jobId}/`;

export function createPhotoService(db: Db, jobs: JobService, storage: Storage) {
  const present = async (tenantId: string, rows: (typeof jobPhotos.$inferSelect)[]) => {
    const uploaders = rows.length
      ? await scoped(db, tenantId).select(users, {
          where: inArray(users.id, [...new Set(rows.map((r) => r.uploadedBy))]),
        })
      : [];
    const names = new Map(uploaders.map((u) => [u.id, u.name]));
    return Promise.all(
      rows.map(async (r): Promise<JobPhoto> => ({
        id: r.id,
        jobId: r.jobId,
        caption: r.caption,
        url: await storage.getDownloadUrl(r.storageKey),
        uploadedBy: r.uploadedBy,
        uploadedByName: names.get(r.uploadedBy) ?? 'Unknown',
        createdAt: r.createdAt.toISOString(),
      })),
    );
  };

  return {
    async list(tenantId: string, jobId: string, viewer: Viewer): Promise<JobPhotoList> {
      await jobs.assertAccess(tenantId, jobId, viewer);
      const rows = await scoped(db, tenantId).select(jobPhotos, {
        where: eq(jobPhotos.jobId, jobId),
        orderBy: [desc(jobPhotos.createdAt), desc(jobPhotos.id)],
        limit: PHOTO_LIST_LIMIT,
      });
      return { items: await present(tenantId, rows) };
    },

    /** Step 1: hand out a signed PUT URL for a new key under this tenant and job. */
    async createUploadUrl(
      tenantId: string,
      jobId: string,
      viewer: Viewer,
      body: PhotoUploadUrlBody,
    ): Promise<PhotoUploadUrl> {
      await jobs.assertAccess(tenantId, jobId, viewer);
      const storageKey = `${keyPrefix(tenantId, jobId)}${randomUUID()}.${EXTENSIONS[body.contentType]}`;
      const signed = await storage.getUploadUrl(storageKey, {
        contentType: body.contentType,
        size: body.size,
      });
      return { uploadUrl: signed.url, storageKey, headers: signed.headers };
    },

    /**
     * Step 2: after the browser has uploaded, check the object really is there and is a
     * reasonable image under this job's prefix, then create the record.
     */
    async confirm(
      tenantId: string,
      jobId: string,
      viewer: Viewer,
      body: ConfirmPhotoBody,
    ): Promise<JobPhoto> {
      await jobs.assertAccess(tenantId, jobId, viewer);
      const prefix = keyPrefix(tenantId, jobId);
      const rest = body.storageKey.slice(prefix.length);
      // The key must be exactly what createUploadUrl issues; anything else could point at
      // another tenant's or job's object.
      if (!body.storageKey.startsWith(prefix) || !/^[0-9a-f-]{36}\.(jpg|png|webp)$/.test(rest)) {
        throw badRequest('Invalid photo key');
      }
      const t = scoped(db, tenantId);
      if ((await t.count(jobPhotos, eq(jobPhotos.storageKey, body.storageKey))) > 0) {
        throw conflict('Photo already added');
      }
      const stat = await storage.statObject(body.storageKey);
      if (!stat) throw badRequest('Upload not found. Try uploading the photo again.');
      const typeOk = (PHOTO_CONTENT_TYPES as readonly string[]).includes(stat.contentType ?? '');
      if (!typeOk || stat.size > PHOTO_MAX_BYTES) {
        await storage.deleteObject(body.storageKey);
        throw badRequest('Uploaded file is not an acceptable photo');
      }
      const [row] = await t
        .insert(jobPhotos, {
          jobId,
          storageKey: body.storageKey,
          caption: body.caption ?? null,
          uploadedBy: viewer.userId,
        })
        .returning();
      if (!row) throw new Error('photo insert returned no row');
      const [photo] = await present(tenantId, [row]);
      if (!photo) throw new Error('photo present returned no row');
      return photo;
    },
  };
}

export type PhotoService = ReturnType<typeof createPhotoService>;
