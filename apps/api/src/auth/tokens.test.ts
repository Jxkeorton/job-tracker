import { SignJWT } from 'jose';
import { describe, expect, it } from 'vitest';
import { createTokenSigner, hashRefreshToken, newRefreshToken } from './tokens';

const secret = 'unit-test-secret-unit-test-secret-1234';
const ctx = {
  userId: '11111111-1111-4111-8111-111111111111',
  tenantId: '22222222-2222-4222-8222-222222222222',
  role: 'office' as const,
};

describe('access tokens', () => {
  it('round-trips the auth context', async () => {
    const signer = createTokenSigner(secret, 60);
    expect(await signer.verify(await signer.sign(ctx))).toEqual(ctx);
  });

  it('rejects a token signed with another secret', async () => {
    const token = await createTokenSigner('another-secret-another-secret-12345', 60).sign(ctx);
    await expect(createTokenSigner(secret, 60).verify(token)).rejects.toThrow();
  });

  it('rejects an expired token', async () => {
    const key = new TextEncoder().encode(secret);
    const token = await new SignJWT({ tid: ctx.tenantId, role: ctx.role })
      .setProtectedHeader({ alg: 'HS256' })
      .setSubject(ctx.userId)
      .setExpirationTime(Math.floor(Date.now() / 1000) - 10)
      .sign(key);
    await expect(createTokenSigner(secret, 60).verify(token)).rejects.toThrow();
  });

  it('rejects a validly signed token with an unknown role', async () => {
    const key = new TextEncoder().encode(secret);
    const token = await new SignJWT({ tid: ctx.tenantId, role: 'admin' })
      .setProtectedHeader({ alg: 'HS256' })
      .setSubject(ctx.userId)
      .setExpirationTime('60s')
      .sign(key);
    await expect(createTokenSigner(secret, 60).verify(token)).rejects.toThrow();
  });

  it('rejects an unsigned (alg none) token', async () => {
    const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');
    const token = `${b64({ alg: 'none' })}.${b64({ sub: ctx.userId, tid: ctx.tenantId, role: 'owner' })}.`;
    await expect(createTokenSigner(secret, 60).verify(token)).rejects.toThrow();
  });
});

describe('refresh tokens', () => {
  it('generates unique, long tokens', () => {
    const a = newRefreshToken();
    expect(a.length).toBeGreaterThanOrEqual(43);
    expect(a).not.toBe(newRefreshToken());
  });

  it('hashes deterministically and never returns the token', () => {
    const t = newRefreshToken();
    expect(hashRefreshToken(t)).toBe(hashRefreshToken(t));
    expect(hashRefreshToken(t)).not.toContain(t);
    expect(hashRefreshToken(t)).toMatch(/^[0-9a-f]{64}$/);
  });
});
