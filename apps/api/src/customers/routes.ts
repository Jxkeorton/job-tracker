import type { FastifyInstance } from 'fastify';
import {
  createCustomerBodySchema,
  idParamSchema,
  listQuerySchema,
  updateCustomerBodySchema,
} from '@job-tracker/shared';
import { authOf, requireRole } from '../auth/plugin';
import type { CustomerService } from './service';

export function customerRoutes(app: FastifyInstance, customers: CustomerService) {
  const guard = [app.authenticate, requireRole('owner', 'office')];

  app.get('/customers', { preHandler: guard }, async (req) =>
    customers.list(authOf(req).tenantId, listQuerySchema.parse(req.query)),
  );

  app.post('/customers', { preHandler: guard }, async (req, reply) =>
    reply
      .code(201)
      .send(await customers.create(authOf(req).tenantId, createCustomerBodySchema.parse(req.body))),
  );

  app.get('/customers/:id', { preHandler: guard }, async (req) =>
    customers.getOne(authOf(req).tenantId, idParamSchema.parse(req.params).id),
  );

  app.patch('/customers/:id', { preHandler: guard }, async (req) =>
    customers.update(
      authOf(req).tenantId,
      idParamSchema.parse(req.params).id,
      updateCustomerBodySchema.parse(req.body),
    ),
  );

  app.delete('/customers/:id', { preHandler: guard }, async (req) =>
    customers.remove(authOf(req).tenantId, idParamSchema.parse(req.params).id),
  );
}
