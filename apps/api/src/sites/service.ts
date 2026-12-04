import { and, asc, eq, inArray } from 'drizzle-orm';
import type {
  CreateSiteBody,
  Site,
  SiteListQuery,
  SitePage,
  UpdateSiteBody,
} from '@job-tracker/shared';
import { customers, sites } from '../db/schema';
import { scoped, type Db } from '../db/scoped';
import { pageOffset, searchWhere } from '../db/search';
import { notFound } from '../errors';

type SiteRow = typeof sites.$inferSelect;

export function createSiteService(db: Db) {
  const get = async (tenantId: string, id: string) => {
    const [row] = await scoped(db, tenantId).select(sites, {
      where: eq(sites.id, id),
      limit: 1,
    });
    if (!row) throw notFound('Site');
    return row;
  };

  /** A customer id from a request must belong to the same tenant. */
  const assertCustomer = async (tenantId: string, customerId: string) => {
    const n = await scoped(db, tenantId).count(customers, eq(customers.id, customerId));
    if (n === 0) throw notFound('Customer');
  };

  const customerNames = async (tenantId: string, ids: string[]) => {
    if (ids.length === 0) return new Map<string, string>();
    const rows = await scoped(db, tenantId).select(customers, {
      where: inArray(customers.id, [...new Set(ids)]),
    });
    return new Map(rows.map((c) => [c.id, c.name]));
  };

  const present = async (tenantId: string, rows: SiteRow[]): Promise<Site[]> => {
    const names = await customerNames(
      tenantId,
      rows.map((r) => r.customerId),
    );
    return rows.map((r) => ({
      id: r.id,
      customerId: r.customerId,
      customerName: names.get(r.customerId) ?? '',
      address: r.address,
      notes: r.notes,
      createdAt: r.createdAt.toISOString(),
    }));
  };

  return {
    /** Throws 404 unless the site belongs to the tenant. */
    get,
    present,

    async list(tenantId: string, query: SiteListQuery): Promise<SitePage> {
      const search = searchWhere(query.q, [sites.address, sites.notes]);
      const byCustomer = query.customerId ? eq(sites.customerId, query.customerId) : undefined;
      const where = and(search, byCustomer);
      const t = scoped(db, tenantId);
      const [rows, total] = await Promise.all([
        t.select(sites, {
          where,
          orderBy: [asc(sites.address), asc(sites.id)],
          limit: query.pageSize,
          offset: pageOffset(query.page, query.pageSize),
        }),
        t.count(sites, where),
      ]);
      return {
        items: await present(tenantId, rows),
        total,
        page: query.page,
        pageSize: query.pageSize,
      };
    },

    async getOne(tenantId: string, id: string): Promise<Site> {
      const [site] = await present(tenantId, [await get(tenantId, id)]);
      if (!site) throw notFound('Site');
      return site;
    },

    async create(tenantId: string, body: CreateSiteBody): Promise<Site> {
      await assertCustomer(tenantId, body.customerId);
      const [row] = await scoped(db, tenantId).insert(sites, body).returning();
      if (!row) throw new Error('site insert returned no row');
      const [site] = await present(tenantId, [row]);
      if (!site) throw notFound('Site');
      return site;
    },

    async update(tenantId: string, id: string, body: UpdateSiteBody): Promise<Site> {
      if (body.customerId) await assertCustomer(tenantId, body.customerId);
      const [row] = await scoped(db, tenantId).update(sites, body, eq(sites.id, id)).returning();
      if (!row) throw notFound('Site');
      const [site] = await present(tenantId, [row]);
      if (!site) throw notFound('Site');
      return site;
    },
  };
}

export type SiteService = ReturnType<typeof createSiteService>;
