import { describe, expect, it } from 'vitest';
import { hashPassword, verifyPassword } from './password';

describe('passwords', () => {
  it('hashes with argon2id and verifies the right password', async () => {
    const h = await hashPassword('correct horse');
    expect(h).toMatch(/^\$argon2id\$/);
    expect(await verifyPassword(h, 'correct horse')).toBe(true);
  });

  it('rejects a wrong password', async () => {
    expect(await verifyPassword(await hashPassword('right'), 'wrong')).toBe(false);
  });

  it('salts: same password gives different hashes', async () => {
    expect(await hashPassword('same')).not.toBe(await hashPassword('same'));
  });

  it('returns false for an unknown user (no stored hash)', async () => {
    expect(await verifyPassword(undefined, 'anything')).toBe(false);
  });

  it('returns false for a malformed stored hash instead of throwing', async () => {
    expect(await verifyPassword('garbage', 'x')).toBe(false);
  });
});
