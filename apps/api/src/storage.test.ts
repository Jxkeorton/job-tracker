import { describe, expect, it } from 'vitest';
import { createStorage } from './storage';

const config = {
  S3_ENDPOINT: 'http://minio:9000',
  S3_PUBLIC_ENDPOINT: 'http://localhost:9000',
  S3_ACCESS_KEY: 'minioadmin',
  S3_SECRET_KEY: 'minioadmin',
  S3_BUCKET: 'job-photos',
  S3_FORCE_PATH_STYLE: true,
  S3_REGION: 'auto',
};

// Signing is offline, so these run without a storage server.
describe('storage signed URLs', () => {
  it('signs upload URLs for the public endpoint with the type and length bound in', async () => {
    const s = createStorage(config);
    const { url, headers } = await s.getUploadUrl('t/jobs/j/a.jpg', {
      contentType: 'image/jpeg',
      size: 1234,
    });
    const u = new URL(url);
    expect(u.origin).toBe('http://localhost:9000');
    expect(u.pathname).toBe('/job-photos/t/jobs/j/a.jpg');
    expect(u.searchParams.get('X-Amz-Expires')).toBe('300');
    expect(u.searchParams.get('X-Amz-SignedHeaders')).toContain('content-type');
    expect(u.searchParams.get('X-Amz-SignedHeaders')).toContain('content-length');
    expect(headers).toEqual({ 'content-type': 'image/jpeg' });
  });

  it('signs download URLs for the public endpoint', async () => {
    const s = createStorage(config);
    const u = new URL(await s.getDownloadUrl('t/jobs/j/a.jpg', { expiresIn: 60 }));
    expect(u.origin).toBe('http://localhost:9000');
    expect(u.searchParams.get('X-Amz-Expires')).toBe('60');
  });

  it('falls back to the main endpoint when no public one is set', async () => {
    const s = createStorage({ ...config, S3_PUBLIC_ENDPOINT: undefined });
    expect(new URL(await s.getDownloadUrl('k')).origin).toBe('http://minio:9000');
  });
});
