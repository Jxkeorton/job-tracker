import { z } from 'zod';

/** Blank form fields arrive as ''. Store them as null; absent means "unchanged" on edit. */
export const optionalText = (max: number) =>
  z.preprocess(
    (v) => (typeof v === 'string' && v.trim() === '' ? null : v),
    z.string().trim().max(max).nullable().optional(),
  );

export const requiredText = (max: number) => z.string().trim().min(1, 'Required').max(max);

export const idParamSchema = z.object({ id: z.uuid() });
export type IdParam = z.infer<typeof idParamSchema>;

export const deletedResponseSchema = z.object({ id: z.uuid() });
export type DeletedResponse = z.infer<typeof deletedResponseSchema>;

export const listQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  /** Case-insensitive substring search; which fields it covers depends on the list. */
  q: z.string().trim().max(100).optional(),
});
export type ListQuery = z.infer<typeof listQuerySchema>;

export const pageOf = <T extends z.ZodType>(item: T) =>
  z.object({
    items: z.array(item),
    total: z.number().int().min(0),
    page: z.number().int().min(1),
    pageSize: z.number().int().min(1),
  });
export type Page<T> = { items: T[]; total: number; page: number; pageSize: number };

/** An edit must change something; Drizzle also rejects an empty `set`. */
export const hasChanges = (v: object) => Object.values(v).some((x) => x !== undefined);
export const NO_CHANGES = 'Nothing to update';
