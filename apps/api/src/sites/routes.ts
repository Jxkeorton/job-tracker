import type { FastifyInstance } from 'fastify';
import {
  createSiteBodySchema,
  idParamSchema,
  siteListQuerySchema,
  updateSiteBodySchema,
} from '@job-tracker/shared';
import { authOf, requireRole } from '../auth/plugin';
import type { SiteService } from './service';

export function siteRoutes(app: FastifyInstance, sites: SiteService) {
  const guard = [app.authenticate, requireRole('owner', 'office')];

  app.get('/sites', { preHandler: guard }, async (req) =>
    sites.list(authOf(req).tenantId, siteListQuerySchema.parse(req.query)),
  );

  app.post('/sites', { preHandler: guard }, async (req, reply) =>
    reply
      .code(201)
      .send(await sites.create(authOf(req).tenantId, createSiteBodySchema.parse(req.body))),
  );

  app.get('/sites/:id', { preHandler: guard }, async (req) =>
    sites.getOne(authOf(req).tenantId, idParamSchema.parse(req.params).id),
  );

  app.patch('/sites/:id', { preHandler: guard }, async (req) =>
    sites.update(
      authOf(req).tenantId,
      idParamSchema.parse(req.params).id,
      updateSiteBodySchema.parse(req.body),
    ),
  );
}
