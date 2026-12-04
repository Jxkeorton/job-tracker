import type { FastifyInstance } from 'fastify';
import { inviteBodySchema } from '@job-tracker/shared';
import { authOf, requireRole } from '../auth/plugin';
import type { UserService } from './service';

export function userRoutes(app: FastifyInstance, users: UserService) {
  const guard = [app.authenticate, requireRole('owner', 'office')];

  app.get('/users', { preHandler: guard }, async (req) => ({
    users: await users.list(authOf(req).tenantId),
  }));

  app.post('/users/invite', { preHandler: guard }, async (req, reply) => {
    const body = inviteBodySchema.parse(req.body);
    return reply.code(201).send(await users.invite(authOf(req).tenantId, body));
  });
}
