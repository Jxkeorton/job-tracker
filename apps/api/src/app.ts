import cors from '@fastify/cors';
import Fastify from 'fastify';
import { ZodError } from 'zod';
import type { HealthResponse } from '@job-tracker/shared';
import { authPlugin } from './auth/plugin';
import { authRoutes } from './auth/routes';
import { createAuthService } from './auth/service';
import { createTokenSigner } from './auth/tokens';
import type { Config } from './config';
import type { Db } from './db/scoped';
import { AppError } from './errors';
import { customerRoutes } from './customers/routes';
import { createCustomerService } from './customers/service';
import { noteRoutes } from './notes/routes';
import { createNoteService } from './notes/service';
import { photoRoutes } from './photos/routes';
import { createPhotoService } from './photos/service';
import type { Storage } from './storage';
import { jobRoutes } from './jobs/routes';
import { createJobService } from './jobs/service';
import { siteRoutes } from './sites/routes';
import { createSiteService } from './sites/service';
import { createUserService } from './users/service';
import { userRoutes } from './users/routes';

export interface AppDeps {
  db: Db;
  /** Resolves if the database answers, rejects otherwise. */
  pingDb: () => Promise<void>;
  storage: Storage;
  corsOrigins: string[];
  config: Pick<Config, 'JWT_SECRET' | 'ACCESS_TOKEN_TTL_SECONDS' | 'REFRESH_TOKEN_TTL_DAYS'>;
}

export async function buildApp({ db, pingDb, storage, corsOrigins, config }: AppDeps) {
  const app = Fastify({
    // Auth bodies hold passwords: never log request bodies or authorization headers.
    logger:
      process.env.NODE_ENV === 'test'
        ? false
        : { redact: ['req.headers.authorization', 'req.body'] },
  });

  await app.register(cors, { origin: corsOrigins });

  app.setErrorHandler((err, _req, reply) => {
    if (err instanceof ZodError) {
      return reply.code(400).send({
        error: { code: 'validation_error', message: err.issues.map((i) => i.message).join('; ') },
      });
    }
    if (err instanceof AppError) {
      return reply.code(err.statusCode).send({ error: { code: err.code, message: err.message } });
    }
    const status = (err as { statusCode?: number }).statusCode;
    if (status && status >= 400 && status < 500) {
      return reply.code(status).send({ error: { code: 'bad_request', message: 'Bad request' } });
    }
    app.log.error(err);
    return reply.code(500).send({ error: { code: 'internal', message: 'Internal server error' } });
  });

  const signer = createTokenSigner(config.JWT_SECRET, config.ACCESS_TOKEN_TTL_SECONDS);
  await app.register(authPlugin, { signer });

  app.get('/health', async (_req, reply) => {
    try {
      await pingDb();
      return { status: 'ok', db: 'ok' } satisfies HealthResponse;
    } catch {
      return reply.code(503).send({ status: 'error', db: 'error' } satisfies HealthResponse);
    }
  });

  authRoutes(app, createAuthService({ db, signer, refreshTtlDays: config.REFRESH_TOKEN_TTL_DAYS }));
  userRoutes(app, createUserService(db));
  customerRoutes(app, createCustomerService(db));
  siteRoutes(app, createSiteService(db));
  const jobs = createJobService(db);
  jobRoutes(app, jobs);
  noteRoutes(app, createNoteService(db, jobs));
  photoRoutes(app, createPhotoService(db, jobs, storage));

  return app;
}
