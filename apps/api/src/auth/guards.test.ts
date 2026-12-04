import type { FastifyRequest } from 'fastify';
import { describe, expect, it } from 'vitest';
import { authOf, requireRole } from './plugin';

const reqWith = (role?: 'owner' | 'office' | 'worker') =>
  ({
    auth: role && { userId: 'u', tenantId: 't', role },
  }) as unknown as FastifyRequest;

describe('requireRole', () => {
  it('allows a listed role', async () => {
    await expect(requireRole('owner', 'office')(reqWith('office'))).resolves.toBeUndefined();
  });

  it('forbids an unlisted role', async () => {
    await expect(requireRole('owner', 'office')(reqWith('worker'))).rejects.toMatchObject({
      statusCode: 403,
    });
  });

  it('is unauthorized when authenticate has not run', async () => {
    await expect(requireRole('owner')(reqWith())).rejects.toMatchObject({ statusCode: 401 });
  });
});

describe('authOf', () => {
  it('returns the context or throws 401', () => {
    expect(authOf(reqWith('owner')).role).toBe('owner');
    expect(() => authOf(reqWith())).toThrowError(expect.objectContaining({ statusCode: 401 }));
  });
});
