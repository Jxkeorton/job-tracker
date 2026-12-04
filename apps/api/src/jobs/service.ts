import { and, asc, desc, eq, inArray, isNull, lte, or, sql, type SQL } from 'drizzle-orm';
import {
  jobStatusSchema,
  WORKER_STATUSES,
  type CreateJobBody,
  type Job,
  type JobBoard,
  type JobBoardQuery,
  type JobListQuery,
  type JobPage,
  type JobStatus,
  type Role,
  type UpdateJobBody,
} from '@job-tracker/shared';
import { customers, jobAssignments, jobs, sites, users } from '../db/schema';
import { scoped, type Db } from '../db/scoped';
import { pageOffset, searchWhere } from '../db/search';
import { badRequest, forbidden, notFound } from '../errors';

type JobRow = typeof jobs.$inferSelect;

/** Who is asking. Workers only ever see jobs assigned to them. */
export interface Viewer {
  userId: string;
  role: Role;
}

const BOARD_COLUMN_LIMIT = 50;
/** Statuses that count as "on today" for the worker view. */
const ACTIVE_STATUSES: JobStatus[] = ['booked', 'in_progress'];
type Filters = JobBoardQuery & { status?: JobStatus; today?: string };

export function createJobService(db: Db) {
  /** Ids of the jobs a user is assigned to. */
  const assignedJobIds = async (tenantId: string, userId: string) =>
    (
      await scoped(db, tenantId).select(jobAssignments, {
        where: eq(jobAssignments.userId, userId),
      })
    ).map((a) => a.jobId);

  /** Workers get a 404 (not 403) for jobs that are not theirs, so ids do not leak. */
  const get = async (tenantId: string, id: string, viewer?: Viewer) => {
    const [row] = await scoped(db, tenantId).select(jobs, { where: eq(jobs.id, id), limit: 1 });
    if (!row) throw notFound('Job');
    if (viewer?.role === 'worker') {
      const mine = await scoped(db, tenantId).count(
        jobAssignments,
        and(eq(jobAssignments.jobId, id), eq(jobAssignments.userId, viewer.userId)),
      );
      if (mine === 0) throw notFound('Job');
    }
    return row;
  };

  /** Builds the WHERE for lists and the board; undefined means "no match possible". */
  const filterWhere = async (
    tenantId: string,
    f: Filters,
    viewer: Viewer,
  ): Promise<SQL | undefined | false> => {
    // A worker is always limited to their own jobs; an assignee filter narrows it further.
    const assignee = viewer.role === 'worker' ? viewer.userId : f.assigneeId;
    let ids: string[] | undefined;
    if (assignee) {
      ids = await assignedJobIds(tenantId, assignee);
      if (ids.length === 0) return false;
    }
    return and(
      searchWhere(f.q, [jobs.title]),
      f.siteId ? eq(jobs.siteId, f.siteId) : undefined,
      f.status ? eq(jobs.status, f.status) : undefined,
      ids ? inArray(jobs.id, ids) : undefined,
      // Span is start..due; a missing end falls back to the other date, none at all never matches.
      f.from ? sql`coalesce(${jobs.dueDate}, ${jobs.startDate}) >= ${f.from}` : undefined,
      f.to ? sql`coalesce(${jobs.startDate}, ${jobs.dueDate}) <= ${f.to}` : undefined,
      f.today
        ? and(
            inArray(jobs.status, ACTIVE_STATUSES),
            or(isNull(jobs.startDate), lte(jobs.startDate, f.today)),
          )
        : undefined,
    );
  };

  /** A site id from a request must belong to the same tenant. */
  const assertSite = async (tenantId: string, siteId: string) => {
    const n = await scoped(db, tenantId).count(sites, eq(sites.id, siteId));
    if (n === 0) throw notFound('Site');
  };

  const present = async (tenantId: string, rows: JobRow[]): Promise<Job[]> => {
    const t = scoped(db, tenantId);
    const siteRows = rows.length
      ? await t.select(sites, { where: inArray(sites.id, [...new Set(rows.map((r) => r.siteId))]) })
      : [];
    const customerRows = siteRows.length
      ? await t.select(customers, {
          where: inArray(customers.id, [...new Set(siteRows.map((s) => s.customerId))]),
        })
      : [];
    const assignments = rows.length
      ? await t.select(jobAssignments, {
          where: inArray(
            jobAssignments.jobId,
            rows.map((r) => r.id),
          ),
        })
      : [];
    const staff = assignments.length
      ? await t.select(users, {
          where: inArray(users.id, [...new Set(assignments.map((a) => a.userId))]),
          orderBy: asc(users.name),
        })
      : [];
    const assigneesByJob = new Map<string, { id: string; name: string }[]>();
    for (const u of staff) {
      for (const a of assignments.filter((x) => x.userId === u.id)) {
        assigneesByJob.set(a.jobId, [
          ...(assigneesByJob.get(a.jobId) ?? []),
          { id: u.id, name: u.name },
        ]);
      }
    }
    const siteById = new Map(siteRows.map((s) => [s.id, s]));
    const customerName = new Map(customerRows.map((c) => [c.id, c.name]));
    return rows.map((r) => {
      const site = siteById.get(r.siteId);
      return {
        id: r.id,
        siteId: r.siteId,
        siteAddress: site?.address ?? '',
        customerId: site?.customerId ?? '',
        customerName: (site && customerName.get(site.customerId)) ?? '',
        title: r.title,
        description: r.description,
        status: r.status,
        startDate: r.startDate,
        dueDate: r.dueDate,
        assignees: assigneesByJob.get(r.id) ?? [],
        createdBy: r.createdBy,
        createdAt: r.createdAt.toISOString(),
        updatedAt: r.updatedAt.toISOString(),
      };
    });
  };

  const presentOne = async (tenantId: string, row: JobRow) => {
    const [job] = await present(tenantId, [row]);
    if (!job) throw notFound('Job');
    return job;
  };

  return {
    async list(tenantId: string, query: JobListQuery, viewer: Viewer): Promise<JobPage> {
      const empty = { items: [], total: 0, page: query.page, pageSize: query.pageSize };
      const where = await filterWhere(tenantId, query, viewer);
      if (where === false) return empty;
      const t = scoped(db, tenantId);
      const [rows, total] = await Promise.all([
        t.select(jobs, {
          where,
          orderBy: [desc(jobs.createdAt), desc(jobs.id)],
          limit: query.pageSize,
          offset: pageOffset(query.page, query.pageSize),
        }),
        t.count(jobs, where),
      ]);
      return {
        items: await present(tenantId, rows),
        total,
        page: query.page,
        pageSize: query.pageSize,
      };
    },

    /** One column per status, each capped; `total` says how many exist beyond the cap. */
    async board(tenantId: string, query: JobBoardQuery, viewer: Viewer): Promise<JobBoard> {
      const where = await filterWhere(tenantId, query, viewer);
      const t = scoped(db, tenantId);
      const columns = await Promise.all(
        jobStatusSchema.options.map(async (status) => {
          if (where === false) return { status, total: 0, items: [] };
          const inColumn = and(where, eq(jobs.status, status));
          const [rows, total] = await Promise.all([
            t.select(jobs, {
              where: inColumn,
              orderBy: [sql`${jobs.dueDate} asc nulls last`, desc(jobs.createdAt), desc(jobs.id)],
              limit: BOARD_COLUMN_LIMIT,
            }),
            t.count(jobs, inColumn),
          ]);
          return { status, total, items: await present(tenantId, rows) };
        }),
      );
      return { columns };
    },

    /** Throws 404 unless the viewer may see the job (workers: only their own). */
    async assertAccess(tenantId: string, id: string, viewer: Viewer): Promise<void> {
      await get(tenantId, id, viewer);
    },

    async getOne(tenantId: string, id: string, viewer: Viewer): Promise<Job> {
      return presentOne(tenantId, await get(tenantId, id, viewer));
    },

    /** Office may set any status; a worker only on their own jobs and only to WORKER_STATUSES. */
    async setStatus(tenantId: string, id: string, status: JobStatus, viewer: Viewer): Promise<Job> {
      await get(tenantId, id, viewer);
      if (viewer.role === 'worker' && !(WORKER_STATUSES as readonly JobStatus[]).includes(status)) {
        throw forbidden();
      }
      const [row] = await scoped(db, tenantId)
        .update(jobs, { status, updatedAt: new Date() }, eq(jobs.id, id))
        .returning();
      if (!row) throw notFound('Job');
      return presentOne(tenantId, row);
    },

    /** Replaces the assignee set. Every user must belong to the tenant. */
    async setAssignees(tenantId: string, id: string, userIds: string[]): Promise<Job> {
      const job = await get(tenantId, id);
      if (userIds.length > 0) {
        const found = await scoped(db, tenantId).count(users, inArray(users.id, userIds));
        if (found !== userIds.length) throw notFound('User');
      }
      await db.transaction(async (tx) => {
        const t = scoped(tx, tenantId);
        await t.delete(jobAssignments, eq(jobAssignments.jobId, id));
        for (const userId of userIds) await t.insert(jobAssignments, { jobId: id, userId });
      });
      return presentOne(tenantId, job);
    },

    async create(tenantId: string, userId: string, body: CreateJobBody): Promise<Job> {
      await assertSite(tenantId, body.siteId);
      const [row] = await scoped(db, tenantId)
        .insert(jobs, { ...body, createdBy: userId })
        .returning();
      if (!row) throw new Error('job insert returned no row');
      return presentOne(tenantId, row);
    },

    async update(tenantId: string, id: string, body: UpdateJobBody): Promise<Job> {
      if (body.siteId) await assertSite(tenantId, body.siteId);
      const current = await get(tenantId, id);
      // The schema only compares dates present in the same request, so check the merged result.
      const start = body.startDate === undefined ? current.startDate : body.startDate;
      const due = body.dueDate === undefined ? current.dueDate : body.dueDate;
      if (start && due && due < start) {
        throw badRequest('Due date cannot be before the start date');
      }
      const [row] = await scoped(db, tenantId)
        .update(jobs, { ...body, updatedAt: new Date() }, eq(jobs.id, id))
        .returning();
      if (!row) throw notFound('Job');
      return presentOne(tenantId, row);
    },
  };
}

export type JobService = ReturnType<typeof createJobService>;
