import { z } from 'zod';

export const createNoteBodySchema = z.object({
  body: z.string().trim().min(1, 'Write a note first').max(5000),
});
export type CreateNoteBody = z.infer<typeof createNoteBodySchema>;

export const jobNoteSchema = z.object({
  id: z.uuid(),
  jobId: z.uuid(),
  authorId: z.uuid(),
  authorName: z.string(),
  body: z.string(),
  createdAt: z.string(),
});
export type JobNote = z.infer<typeof jobNoteSchema>;

/** Newest first. Not paged: a job has tens of notes, so the API caps the list instead. */
export const jobNoteListSchema = z.object({ items: z.array(jobNoteSchema) });
export type JobNoteList = z.infer<typeof jobNoteListSchema>;
