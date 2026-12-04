import { describe, expect, it } from 'vitest';
import { statusLabel } from './status';

describe('statusLabel', () => {
  it('covers each state', () => {
    expect(statusLabel(undefined, false)).toBe('Checking API…');
    expect(statusLabel(undefined, true)).toBe('API unreachable');
    expect(statusLabel({ status: 'ok', db: 'ok' }, false)).toBe('API healthy');
    expect(statusLabel({ status: 'error', db: 'error' }, false)).toMatch(/unhealthy/);
  });
});
