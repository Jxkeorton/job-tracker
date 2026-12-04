import type { FastifyInstance } from 'fastify';
import {
  createJobBodySchema,
  idParamSchema,
  jobBoardQuerySchema,
  jobListQuerySchema,
  jobStatusBodySchema,
  setAssigneesBodySchema,
  updateJobBodySchema,
} from '@job-tracker/shared';
import { authOf, requireRole } from '../auth/plugin';
import type { JobService, Viewer } from './service';

export function jobRoutes(app: FastifyInstance, jobs: JobService) {
  const office = [app.authenticate, requireRole('owner', 'office')];
  // Workers may read and set the status of their own jobs; the service enforces which.
  const anyRole = [app.authenticate];
  const viewerOf = (req: Parameters<typeof authOf>[0]): Viewer => {
    const { userId, role } = authOf(req);
    return { userId, role };
  };

  app.get('/jobs', { preHandler: anyRole }, async (req) =>
    jobs.list(authOf(req).tenantId, jobListQuerySchema.parse(req.query), viewerOf(req)),
  );

  app.get('/jobs/board', { preHandler: office }, async (req) =>
    jobs.board(authOf(req).tenantId, jobBoardQuerySchema.parse(req.query), viewerOf(req)),
  );

  app.post('/jobs', { preHandler: office }, async (req, reply) => {
    const { tenantId, userId } = authOf(req);
    return reply
      .code(201)
      .send(await jobs.create(tenantId, userId, createJobBodySchema.parse(req.body)));
  });

  app.get('/jobs/:id', { preHandler: anyRole }, async (req) =>
    jobs.getOne(authOf(req).tenantId, idParamSchema.parse(req.params).id, viewerOf(req)),
  );

  app.patch('/jobs/:id', { preHandler: office }, async (req) =>
    jobs.update(
      authOf(req).tenantId,
      idParamSchema.parse(req.params).id,
      updateJobBodySchema.parse(req.body),
    ),
  );

  app.patch('/jobs/:id/status', { preHandler: anyRole }, async (req) =>
    jobs.setStatus(
      authOf(req).tenantId,
      idParamSchema.parse(req.params).id,
      jobStatusBodySchema.parse(req.body).status,
      viewerOf(req),
    ),
  );

  app.put('/jobs/:id/assignees', { preHandler: office }, async (req) =>
    jobs.setAssignees(
      authOf(req).tenantId,
      idParamSchema.parse(req.params).id,
      setAssigneesBodySchema.parse(req.body).userIds,
    ),
  );
}
