import { createHash, randomBytes } from 'node:crypto';
import { jwtVerify, SignJWT } from 'jose';
import { roleSchema, type Role } from '@job-tracker/shared';
import { z } from 'zod';

export interface AuthContext {
  userId: string;
  tenantId: string;
  role: Role;
}

const claimsSchema = z.object({ sub: z.uuid(), tid: z.uuid(), role: roleSchema });

export function createTokenSigner(secret: string, accessTtlSeconds: number) {
  const key = new TextEncoder().encode(secret);
  return {
    accessTtlSeconds,
    sign: (ctx: AuthContext) =>
      new SignJWT({ tid: ctx.tenantId, role: ctx.role })
        .setProtectedHeader({ alg: 'HS256' })
        .setSubject(ctx.userId)
        .setIssuedAt()
        .setExpirationTime(`${accessTtlSeconds}s`)
        .sign(key),
    verify: async (token: string): Promise<AuthContext> => {
      const { payload } = await jwtVerify(token, key, { algorithms: ['HS256'] });
      const claims = claimsSchema.parse(payload);
      return { userId: claims.sub, tenantId: claims.tid, role: claims.role };
    },
  };
}

export type TokenSigner = ReturnType<typeof createTokenSigner>;

export const newRefreshToken = () => randomBytes(32).toString('base64url');
// Refresh tokens are high-entropy random values, so a fast hash is sufficient.
export const hashRefreshToken = (token: string) => createHash('sha256').update(token).digest('hex');
