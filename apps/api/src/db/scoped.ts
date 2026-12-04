import { and, count, eq, type SQL } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import type { PgColumn, PgTable } from 'drizzle-orm/pg-core';
import { users } from './schema';

export type Db = NodePgDatabase;
/** A Db or a transaction handle. */
export type Executor = Pick<Db, 'select' | 'insert' | 'update' | 'delete'>;

export type TenantTable = PgTable & { tenantId: PgColumn };

/**
 * The only way to touch tenant-owned tables. Every read, update and delete is
 * filtered by `tenantId`, and inserts always stamp it. Add tables here, never
 * query them directly.
 */
export function scoped(db: Executor, tenantId: string) {
  const inTenant = <T extends TenantTable>(table: T, where?: SQL) =>
    where ? and(eq(table.tenantId, tenantId), where) : eq(table.tenantId, tenantId);

  return {
    select: async <T extends TenantTable>(
      table: T,
      opts: {
        where?: SQL;
        orderBy?: SQL | PgColumn | (SQL | PgColumn)[];
        limit?: number;
        offset?: number;
      } = {},
    ): Promise<T['$inferSelect'][]> => {
      // Drizzle cannot infer the row type from a generic table, so it is asserted here.
      let q = db
        .select()
        .from(table as TenantTable)
        .where(inTenant(table, opts.where))
        .$dynamic();
      if (opts.orderBy) q = q.orderBy(...[opts.orderBy].flat());
      if (opts.limit !== undefined) q = q.limit(opts.limit);
      if (opts.offset !== undefined) q = q.offset(opts.offset);
      return (await q) as T['$inferSelect'][];
    },
    count: async <T extends TenantTable>(table: T, where?: SQL): Promise<number> => {
      const [row] = await db
        .select({ n: count() })
        .from(table as TenantTable)
        .where(inTenant(table, where));
      return row?.n ?? 0;
    },
    insert: <T extends TenantTable>(table: T, values: Omit<T['$inferInsert'], 'tenantId'>) =>
      // The spread cannot be narrowed to T['$inferInsert'] for a generic table.
      db.insert(table).values({ ...values, tenantId } as T['$inferInsert']),
    update: <T extends TenantTable>(table: T, set: Partial<T['$inferInsert']>, where?: SQL) =>
      db.update(table).set(set).where(inTenant(table, where)),
    delete: <T extends TenantTable>(table: T, where?: SQL) =>
      db.delete(table).where(inTenant(table, where)),
  };
}

export type Scoped = ReturnType<typeof scoped>;

/**
 * Pre-auth lookups. Before login or token refresh the tenant is not known yet,
 * so these are the only unscoped reads on a tenant table. Emails are globally
 * unique, and the tenant id comes from the row that is found.
 */
export async function findUserByEmail(db: Executor, email: string) {
  const [row] = await db.select().from(users).where(eq(users.email, email)).limit(1);
  return row;
}

export async function findUserById(db: Executor, id: string) {
  const [row] = await db.select().from(users).where(eq(users.id, id)).limit(1);
  return row;
}
