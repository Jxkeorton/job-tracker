import { desc, eq, inArray } from 'drizzle-orm';
import type { CreateNoteBody, JobNote, JobNoteList } from '@job-tracker/shared';
import { jobNotes, users } from '../db/schema';
import { scoped, type Db } from '../db/scoped';
import type { JobService, Viewer } from '../jobs/service';

const NOTE_LIST_LIMIT = 500;

export function createNoteService(db: Db, jobs: JobService) {
  const present = async (tenantId: string, rows: (typeof jobNotes.$inferSelect)[]) => {
    const authors = rows.length
      ? await scoped(db, tenantId).select(users, {
          where: inArray(users.id, [...new Set(rows.map((r) => r.authorId))]),
        })
      : [];
    const names = new Map(authors.map((u) => [u.id, u.name]));
    return rows.map((r): JobNote => ({
      id: r.id,
      jobId: r.jobId,
      authorId: r.authorId,
      authorName: names.get(r.authorId) ?? 'Unknown',
      body: r.body,
      createdAt: r.createdAt.toISOString(),
    }));
  };

  return {
    async list(tenantId: string, jobId: string, viewer: Viewer): Promise<JobNoteList> {
      await jobs.assertAccess(tenantId, jobId, viewer);
      const rows = await scoped(db, tenantId).select(jobNotes, {
        where: eq(jobNotes.jobId, jobId),
        orderBy: [desc(jobNotes.createdAt), desc(jobNotes.id)],
        limit: NOTE_LIST_LIMIT,
      });
      return { items: await present(tenantId, rows) };
    },

    async create(
      tenantId: string,
      jobId: string,
      viewer: Viewer,
      body: CreateNoteBody,
    ): Promise<JobNote> {
      await jobs.assertAccess(tenantId, jobId, viewer);
      const [row] = await scoped(db, tenantId)
        .insert(jobNotes, { jobId, authorId: viewer.userId, body: body.body })
        .returning();
      if (!row) throw new Error('note insert returned no row');
      const [note] = await present(tenantId, [row]);
      if (!note) throw new Error('note present returned no row');
      return note;
    },
  };
}

export type NoteService = ReturnType<typeof createNoteService>;
