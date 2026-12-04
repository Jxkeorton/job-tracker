import type { FastifyInstance } from 'fastify';
import { createNoteBodySchema, idParamSchema } from '@job-tracker/shared';
import { authOf } from '../auth/plugin';
import type { Viewer } from '../jobs/service';
import type { NoteService } from './service';

export function noteRoutes(app: FastifyInstance, notes: NoteService) {
  // Any role; the service limits workers to jobs assigned to them.
  const guard = [app.authenticate];
  const viewerOf = (req: Parameters<typeof authOf>[0]): Viewer => {
    const { userId, role } = authOf(req);
    return { userId, role };
  };

  app.get('/jobs/:id/notes', { preHandler: guard }, async (req) =>
    notes.list(authOf(req).tenantId, idParamSchema.parse(req.params).id, viewerOf(req)),
  );

  app.post('/jobs/:id/notes', { preHandler: guard }, async (req, reply) =>
    reply
      .code(201)
      .send(
        await notes.create(
          authOf(req).tenantId,
          idParamSchema.parse(req.params).id,
          viewerOf(req),
          createNoteBodySchema.parse(req.body),
        ),
      ),
  );
}
