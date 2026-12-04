import { asc, eq } from 'drizzle-orm';
import type {
  CreateCustomerBody,
  Customer,
  CustomerPage,
  ListQuery,
  UpdateCustomerBody,
} from '@job-tracker/shared';
import { customers, sites } from '../db/schema';
import { scoped, type Db } from '../db/scoped';
import { pageOffset, searchWhere } from '../db/search';
import { conflict, notFound } from '../errors';

export const toCustomer = (c: typeof customers.$inferSelect): Customer => ({
  id: c.id,
  name: c.name,
  phone: c.phone,
  email: c.email,
  createdAt: c.createdAt.toISOString(),
});

export function createCustomerService(db: Db) {
  const get = async (tenantId: string, id: string) => {
    const [row] = await scoped(db, tenantId).select(customers, {
      where: eq(customers.id, id),
      limit: 1,
    });
    if (!row) throw notFound('Customer');
    return row;
  };

  return {
    /** Throws 404 unless the customer belongs to the tenant. */
    get,

    async list(tenantId: string, query: ListQuery): Promise<CustomerPage> {
      const where = searchWhere(query.q, [customers.name, customers.phone, customers.email]);
      const t = scoped(db, tenantId);
      const [rows, total] = await Promise.all([
        t.select(customers, {
          where,
          orderBy: [asc(customers.name), asc(customers.id)],
          limit: query.pageSize,
          offset: pageOffset(query.page, query.pageSize),
        }),
        t.count(customers, where),
      ]);
      return { items: rows.map(toCustomer), total, page: query.page, pageSize: query.pageSize };
    },

    async getOne(tenantId: string, id: string): Promise<Customer> {
      return toCustomer(await get(tenantId, id));
    },

    async create(tenantId: string, body: CreateCustomerBody): Promise<Customer> {
      const [row] = await scoped(db, tenantId).insert(customers, body).returning();
      if (!row) throw new Error('customer insert returned no row');
      return toCustomer(row);
    },

    async update(tenantId: string, id: string, body: UpdateCustomerBody): Promise<Customer> {
      const [row] = await scoped(db, tenantId)
        .update(customers, body, eq(customers.id, id))
        .returning();
      if (!row) throw notFound('Customer');
      return toCustomer(row);
    },

    async remove(tenantId: string, id: string): Promise<{ id: string }> {
      await get(tenantId, id);
      const t = scoped(db, tenantId);
      if ((await t.count(sites, eq(sites.customerId, id))) > 0) {
        throw conflict('This customer still has sites. Remove or move them first.');
      }
      await t.delete(customers, eq(customers.id, id));
      return { id };
    },
  };
}

export type CustomerService = ReturnType<typeof createCustomerService>;
