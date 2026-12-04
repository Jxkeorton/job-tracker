import { randomBytes } from 'node:crypto';
import { asc } from 'drizzle-orm';
import type { InviteBody, InviteResponse, User } from '@job-tracker/shared';
import { hashPassword } from '../auth/password';
import { users } from '../db/schema';
import { findUserByEmail, scoped, type Db } from '../db/scoped';
import { conflict } from '../errors';

const toUser = (u: typeof users.$inferSelect): User => ({
  id: u.id,
  tenantId: u.tenantId,
  email: u.email,
  name: u.name,
  role: u.role,
});

export function createUserService(db: Db) {
  return {
    async list(tenantId: string): Promise<User[]> {
      const rows = await scoped(db, tenantId).select(users, { orderBy: asc(users.createdAt) });
      return rows.map(toUser);
    },

    async invite(tenantId: string, body: InviteBody): Promise<InviteResponse> {
      if (await findUserByEmail(db, body.email)) throw conflict('Email already registered');
      const temporaryPassword = randomBytes(12).toString('base64url');
      const [row] = await scoped(db, tenantId)
        .insert(users, {
          email: body.email,
          name: body.name,
          role: body.role,
          passwordHash: await hashPassword(temporaryPassword),
        })
        .returning();
      if (!row) throw new Error('user insert returned no row');
      return { user: toUser(row), temporaryPassword };
    },
  };
}

export type UserService = ReturnType<typeof createUserService>;
