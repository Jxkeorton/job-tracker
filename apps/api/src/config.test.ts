import { describe, expect, it } from 'vitest';
import { loadConfig } from './config';

const base = {
  DATABASE_URL: 'postgres://x',
  JWT_SECRET: 'x'.repeat(32),
  S3_ENDPOINT: 'http://minio:9000',
  S3_ACCESS_KEY: 'key',
  S3_SECRET_KEY: 'secret',
  S3_BUCKET: 'photos',
};

describe('loadConfig', () => {
  it('applies defaults and coerces numbers', () => {
    const c = loadConfig({ ...base, API_PORT: '4000' });
    expect(c.API_PORT).toBe(4000);
    expect(c.ACCESS_TOKEN_TTL_SECONDS).toBe(900);
    expect(c.REFRESH_TOKEN_TTL_DAYS).toBe(30);
    expect(c.CORS_ORIGINS).toBe('');
    expect(c.S3_REGION).toBe('auto');
    expect(c.S3_FORCE_PATH_STYLE).toBe(false);
    expect(c.S3_PUBLIC_ENDPOINT).toBeUndefined();
  });

  it('parses S3_FORCE_PATH_STYLE as a boolean', () => {
    expect(loadConfig({ ...base, S3_FORCE_PATH_STYLE: 'true' }).S3_FORCE_PATH_STYLE).toBe(true);
    expect(() => loadConfig({ ...base, S3_FORCE_PATH_STYLE: 'yes' })).toThrow();
  });

  it('requires the S3 settings', () => {
    expect(() => loadConfig({ ...base, S3_BUCKET: undefined })).toThrow();
  });

  it('rejects a short JWT secret', () => {
    expect(() => loadConfig({ ...base, JWT_SECRET: 'short' })).toThrow();
  });

  it('requires DATABASE_URL', () => {
    expect(() => loadConfig({ JWT_SECRET: base.JWT_SECRET })).toThrow();
  });
});
