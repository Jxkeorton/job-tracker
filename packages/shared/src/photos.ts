import { z } from 'zod';
import { optionalText } from './common';

/** What the browser may upload. The web app converts every photo to JPEG before sending. */
export const PHOTO_CONTENT_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
export const PHOTO_MAX_BYTES = 5 * 1024 * 1024;

export const photoUploadUrlBodySchema = z.object({
  contentType: z.enum(PHOTO_CONTENT_TYPES),
  size: z.number().int().positive().max(PHOTO_MAX_BYTES, 'Photo is too large (5 MB max)'),
});
export type PhotoUploadUrlBody = z.infer<typeof photoUploadUrlBodySchema>;

export const photoUploadUrlSchema = z.object({
  uploadUrl: z.url(),
  storageKey: z.string(),
  /** Headers the browser must send with the PUT, exactly as given. */
  headers: z.record(z.string(), z.string()),
});
export type PhotoUploadUrl = z.infer<typeof photoUploadUrlSchema>;

/** Sent after the browser has PUT the file; creates the photo record. */
export const confirmPhotoBodySchema = z.object({
  storageKey: z.string().min(1).max(300),
  caption: optionalText(500),
});
export type ConfirmPhotoBody = z.infer<typeof confirmPhotoBodySchema>;

export const jobPhotoSchema = z.object({
  id: z.uuid(),
  jobId: z.uuid(),
  caption: z.string().nullable(),
  /** Short-lived signed download URL. */
  url: z.url(),
  uploadedBy: z.uuid(),
  uploadedByName: z.string(),
  createdAt: z.string(),
});
export type JobPhoto = z.infer<typeof jobPhotoSchema>;

export const jobPhotoListSchema = z.object({ items: z.array(jobPhotoSchema) });
export type JobPhotoList = z.infer<typeof jobPhotoListSchema>;
