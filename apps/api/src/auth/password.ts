import { hash, verify } from '@node-rs/argon2';

// Library defaults are argon2id with sane parameters.
export const hashPassword = (password: string) => hash(password);

// Verified against this when the email is unknown so response time does not reveal it.
const dummyHash = await hash('not-a-real-password');

export async function verifyPassword(storedHash: string | undefined, password: string) {
  try {
    const ok = await verify(storedHash ?? dummyHash, password);
    return storedHash !== undefined && ok;
  } catch {
    return false;
  }
}
