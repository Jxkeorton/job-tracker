import type { FastifyInstance } from 'fastify';
import {
  confirmPhotoBodySchema,
  idParamSchema,
  photoUploadUrlBodySchema,
} from '@job-tracker/shared';
import { authOf } from '../auth/plugin';
import type { Viewer } from '../jobs/service';
import type { PhotoService } from './service';

export function photoRoutes(app: FastifyInstance, photos: PhotoService) {
  // Any role; the service limits workers to jobs assigned to them.
  const guard = [app.authenticate];
  const viewerOf = (req: Parameters<typeof authOf>[0]): Viewer => {
    const { userId, role } = authOf(req);
    return { userId, role };
  };

  app.get('/jobs/:id/photos', { preHandler: guard }, async (req) =>
    photos.list(authOf(req).tenantId, idParamSchema.parse(req.params).id, viewerOf(req)),
  );

  app.post('/jobs/:id/photos/upload-url', { preHandler: guard }, async (req) =>
    photos.createUploadUrl(
      authOf(req).tenantId,
      idParamSchema.parse(req.params).id,
      viewerOf(req),
      photoUploadUrlBodySchema.parse(req.body),
    ),
  );

  app.post('/jobs/:id/photos', { preHandler: guard }, async (req, reply) =>
    reply
      .code(201)
      .send(
        await photos.confirm(
          authOf(req).tenantId,
          idParamSchema.parse(req.params).id,
          viewerOf(req),
          confirmPhotoBodySchema.parse(req.body),
        ),
      ),
  );
}
