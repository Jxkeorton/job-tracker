import { describe, expect, it } from 'vitest';
import { inviteBodySchema, loginBodySchema, refreshBodySchema, registerBodySchema } from './auth';

const valid = { firmName: 'Acme', name: 'Sam', email: 'sam@example.com', password: 'longenough' };

describe('registerBodySchema', () => {
  it('accepts a valid body and normalises the email', () => {
    const out = registerBodySchema.parse({ ...valid, email: '  Sam@Example.COM ' });
    expect(out.email).toBe('sam@example.com');
  });

  it('trims names', () => {
    expect(registerBodySchema.parse({ ...valid, firmName: '  Acme  ' }).firmName).toBe('Acme');
  });

  it.each([
    ['empty firm name', { firmName: '   ' }],
    ['empty name', { name: '' }],
    ['bad email', { email: 'not-an-email' }],
    ['short password', { password: 'short' }],
    ['over-long password', { password: 'x'.repeat(129) }],
  ])('rejects %s', (_label, patch) => {
    expect(registerBodySchema.safeParse({ ...valid, ...patch }).success).toBe(false);
  });
});

describe('loginBodySchema', () => {
  it('does not enforce the new-password length rule', () => {
    expect(loginBodySchema.safeParse({ email: 'a@b.co', password: 'x' }).success).toBe(true);
  });
  it('requires a password', () => {
    expect(loginBodySchema.safeParse({ email: 'a@b.co', password: '' }).success).toBe(false);
  });
});

describe('inviteBodySchema', () => {
  it('allows office and worker', () => {
    for (const role of ['office', 'worker']) {
      expect(inviteBodySchema.safeParse({ name: 'N', email: 'n@x.co', role }).success).toBe(true);
    }
  });
  it('does not allow inviting an owner', () => {
    expect(inviteBodySchema.safeParse({ name: 'N', email: 'n@x.co', role: 'owner' }).success).toBe(
      false,
    );
  });
  it('strips unknown keys such as tenantId', () => {
    const out = inviteBodySchema.parse({
      name: 'N',
      email: 'n@x.co',
      role: 'worker',
      tenantId: 'x',
    });
    expect(out).not.toHaveProperty('tenantId');
  });
});

describe('refreshBodySchema', () => {
  it('requires a non-empty token', () => {
    expect(refreshBodySchema.safeParse({ refreshToken: '' }).success).toBe(false);
    expect(refreshBodySchema.safeParse({ refreshToken: 'abc' }).success).toBe(true);
  });
});
