import { and, eq, isNull } from 'drizzle-orm';
import type { AuthResponse } from '@job-tracker/shared';
import type { RegisterBody } from '@job-tracker/shared';
import { findUserByEmail, findUserById, scoped, type Db } from '../db/scoped';
import { refreshTokens, tenants, users } from '../db/schema';
import { conflict, unauthorized } from '../errors';
import { hashPassword, verifyPassword } from './password';
import { hashRefreshToken, newRefreshToken, type TokenSigner } from './tokens';

export interface AuthServiceDeps {
  db: Db;
  signer: TokenSigner;
  refreshTtlDays: number;
}

type UserRow = typeof users.$inferSelect;

const isUniqueViolation = (e: unknown) =>
  typeof e === 'object' && e !== null && (e as { code?: string }).code === '23505';

export function createAuthService({ db, signer, refreshTtlDays }: AuthServiceDeps) {
  async function issueSession(user: UserRow, tenantName: string): Promise<AuthResponse> {
    const refreshToken = newRefreshToken();
    await db.insert(refreshTokens).values({
      userId: user.id,
      tokenHash: hashRefreshToken(refreshToken),
      expiresAt: new Date(Date.now() + refreshTtlDays * 86_400_000),
    });
    return {
      accessToken: await signer.sign({
        userId: user.id,
        tenantId: user.tenantId,
        role: user.role,
      }),
      refreshToken,
      expiresIn: signer.accessTtlSeconds,
      user: {
        id: user.id,
        tenantId: user.tenantId,
        email: user.email,
        name: user.name,
        role: user.role,
      },
      tenantName,
    };
  }

  async function tenantName(tenantId: string) {
    const [t] = await db.select().from(tenants).where(eq(tenants.id, tenantId));
    return t?.name ?? '';
  }

  return {
    async register(body: RegisterBody) {
      if (await findUserByEmail(db, body.email)) throw conflict('Email already registered');
      const passwordHash = await hashPassword(body.password);
      let user: UserRow;
      try {
        user = await db.transaction(async (tx) => {
          const [tenant] = await tx.insert(tenants).values({ name: body.firmName }).returning();
          if (!tenant) throw new Error('tenant insert returned no row');
          const [owner] = await scoped(tx, tenant.id)
            .insert(users, {
              email: body.email,
              passwordHash,
              name: body.name,
              role: 'owner',
            })
            .returning();
          if (!owner) throw new Error('user insert returned no row');
          return owner;
        });
      } catch (e) {
        if (isUniqueViolation(e)) throw conflict('Email already registered');
        throw e;
      }
      return issueSession(user, body.firmName);
    },

    async login(email: string, password: string) {
      const user = await findUserByEmail(db, email);
      if (!(await verifyPassword(user?.passwordHash, password)) || !user) {
        throw unauthorized('Invalid email or password');
      }
      return issueSession(user, await tenantName(user.tenantId));
    },

    /** Rotates the refresh token. Presenting an already-revoked token revokes the whole family. */
    async refresh(token: string) {
      const [row] = await db
        .select()
        .from(refreshTokens)
        .where(eq(refreshTokens.tokenHash, hashRefreshToken(token)));
      if (!row) throw unauthorized('Invalid refresh token');
      if (row.revokedAt) {
        await db
          .update(refreshTokens)
          .set({ revokedAt: new Date() })
          .where(and(eq(refreshTokens.userId, row.userId), isNull(refreshTokens.revokedAt)));
        throw unauthorized('Invalid refresh token');
      }
      if (row.expiresAt <= new Date()) throw unauthorized('Refresh token expired');

      // Conditional update so two concurrent refreshes cannot both succeed.
      const revoked = await db
        .update(refreshTokens)
        .set({ revokedAt: new Date() })
        .where(and(eq(refreshTokens.id, row.id), isNull(refreshTokens.revokedAt)))
        .returning({ id: refreshTokens.id });
      if (revoked.length === 0) throw unauthorized('Invalid refresh token');

      const user = await findUserById(db, row.userId);
      if (!user) throw unauthorized('Invalid refresh token');
      return issueSession(user, await tenantName(user.tenantId));
    },

    async logout(token: string) {
      await db
        .update(refreshTokens)
        .set({ revokedAt: new Date() })
        .where(
          and(
            eq(refreshTokens.tokenHash, hashRefreshToken(token)),
            isNull(refreshTokens.revokedAt),
          ),
        );
    },
  };
}

export type AuthService = ReturnType<typeof createAuthService>;
