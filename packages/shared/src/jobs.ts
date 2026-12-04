import { z } from 'zod';
import {
  hasChanges,
  listQuerySchema,
  NO_CHANGES,
  optionalText,
  pageOf,
  requiredText,
} from './common';

export const jobStatusSchema = z.enum([
  'enquiry',
  'quoted',
  'booked',
  'in_progress',
  'complete',
  'invoiced',
]);
export type JobStatus = z.infer<typeof jobStatusSchema>;

const optionalDate = z.preprocess(
  (v) => (typeof v === 'string' && v.trim() === '' ? null : v),
  z.iso.date('Use a valid date').nullable().optional(),
);

const jobFields = {
  siteId: z.uuid('Choose a site'),
  title: requiredText(200),
  description: optionalText(5000),
  status: jobStatusSchema,
  startDate: optionalDate,
  dueDate: optionalDate,
};

/** ISO dates compare correctly as strings. Only checked when both are present. */
const datesInOrder = (v: { startDate?: string | null; dueDate?: string | null }) =>
  !v.startDate || !v.dueDate || v.dueDate >= v.startDate;
const DATE_ORDER = { message: 'Due date cannot be before the start date', path: ['dueDate'] };

export const createJobBodySchema = z
  .object({ ...jobFields, status: jobFields.status.default('enquiry') })
  .refine(datesInOrder, DATE_ORDER);
export type CreateJobBody = z.infer<typeof createJobBodySchema>;

export const updateJobBodySchema = z
  .object(jobFields)
  .partial()
  .refine(hasChanges, NO_CHANGES)
  .refine(datesInOrder, DATE_ORDER);
export type UpdateJobBody = z.infer<typeof updateJobBodySchema>;

/** Statuses a worker may set on a job assigned to them. */
export const WORKER_STATUSES = ['in_progress', 'complete'] as const satisfies readonly JobStatus[];

/**
 * Filters shared by the list and the board. `from`/`to` match jobs whose start..due span
 * overlaps the range (a job with one date counts as a single day; no dates never match).
 * `today` is the caller's local date: it keeps booked/in-progress jobs that have started
 * (or have no start date), so overdue work stays visible until it is done.
 */
const dateParam = z.iso.date('Use a valid date');
const jobFilterFields = {
  siteId: z.uuid().optional(),
  status: jobStatusSchema.optional(),
  assigneeId: z.uuid().optional(),
  from: dateParam.optional(),
  to: dateParam.optional(),
  today: dateParam.optional(),
};
const rangeInOrder = (v: { from?: string; to?: string }) => !v.from || !v.to || v.to >= v.from;
const RANGE_ORDER = { message: 'End date cannot be before the start date', path: ['to'] };

export const jobListQuerySchema = listQuerySchema
  .extend(jobFilterFields)
  .refine(rangeInOrder, RANGE_ORDER);
export type JobListQuery = z.infer<typeof jobListQuerySchema>;

/** The board shows every status as a column, so it takes no status or paging. */
export const jobBoardQuerySchema = z
  .object({
    q: listQuerySchema.shape.q,
    siteId: jobFilterFields.siteId,
    assigneeId: jobFilterFields.assigneeId,
    from: jobFilterFields.from,
    to: jobFilterFields.to,
  })
  .refine(rangeInOrder, RANGE_ORDER);
export type JobBoardQuery = z.infer<typeof jobBoardQuerySchema>;

export const jobStatusBodySchema = z.object({ status: jobStatusSchema });
export type JobStatusBody = z.infer<typeof jobStatusBodySchema>;

/** Replaces the full set of assignees. An empty list unassigns everyone. */
export const setAssigneesBodySchema = z.object({
  userIds: z
    .array(z.uuid())
    .max(50)
    .transform((ids) => [...new Set(ids)]),
});
export type SetAssigneesBody = z.infer<typeof setAssigneesBodySchema>;

export const assigneeSchema = z.object({ id: z.uuid(), name: z.string() });
export type Assignee = z.infer<typeof assigneeSchema>;

export const jobSchema = z.object({
  id: z.uuid(),
  siteId: z.uuid(),
  siteAddress: z.string(),
  customerId: z.uuid(),
  customerName: z.string(),
  title: z.string(),
  description: z.string().nullable(),
  status: jobStatusSchema,
  startDate: z.string().nullable(),
  dueDate: z.string().nullable(),
  assignees: z.array(assigneeSchema),
  createdBy: z.uuid(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type Job = z.infer<typeof jobSchema>;

export const jobPageSchema = pageOf(jobSchema);
export type JobPage = z.infer<typeof jobPageSchema>;

export const jobBoardSchema = z.object({
  columns: z.array(
    z.object({ status: jobStatusSchema, total: z.number().int(), items: z.array(jobSchema) }),
  ),
});
export type JobBoard = z.infer<typeof jobBoardSchema>;
