import { describe, expect, it } from 'vitest';
import { DEFAULT_API_URL, resolveApiUrl } from './config';

describe('resolveApiUrl', () => {
  it('prefers the runtime value from config.js', () => {
    expect(resolveApiUrl('https://api.staging.example', 'http://localhost:4000')).toBe(
      'https://api.staging.example',
    );
  });

  it('falls back to VITE_API_URL when config.js sets nothing', () => {
    expect(resolveApiUrl(undefined, 'http://localhost:4000')).toBe('http://localhost:4000');
    expect(resolveApiUrl('', 'http://localhost:4000')).toBe('http://localhost:4000');
  });

  it('falls back to localhost when neither is set', () => {
    expect(resolveApiUrl(undefined, undefined)).toBe(DEFAULT_API_URL);
    expect(resolveApiUrl('', '')).toBe(DEFAULT_API_URL);
  });
});
