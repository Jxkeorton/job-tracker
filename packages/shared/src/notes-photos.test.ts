import { describe, expect, it } from 'vitest';
import { confirmPhotoBodySchema, createNoteBodySchema, photoUploadUrlBodySchema } from './index';

describe('notes and photos schemas', () => {
  it('trims notes and rejects blank ones', () => {
    expect(createNoteBodySchema.parse({ body: '  hi ' }).body).toBe('hi');
    expect(createNoteBodySchema.safeParse({ body: '   ' }).success).toBe(false);
    expect(createNoteBodySchema.safeParse({ body: 'x'.repeat(5001) }).success).toBe(false);
  });

  it('only accepts image types within the size limit', () => {
    const ok = { contentType: 'image/jpeg', size: 1000 };
    expect(photoUploadUrlBodySchema.safeParse(ok).success).toBe(true);
    expect(photoUploadUrlBodySchema.safeParse({ ...ok, contentType: 'image/gif' }).success).toBe(
      false,
    );
    expect(photoUploadUrlBodySchema.safeParse({ ...ok, size: 6 * 1024 * 1024 }).success).toBe(
      false,
    );
    expect(photoUploadUrlBodySchema.safeParse({ ...ok, size: 0 }).success).toBe(false);
  });

  it('turns a blank caption into null', () => {
    expect(confirmPhotoBodySchema.parse({ storageKey: 'k', caption: ' ' }).caption).toBeNull();
  });
});
