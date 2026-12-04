import type { FastifyInstance } from 'fastify';
import { loginBodySchema, refreshBodySchema, registerBodySchema } from '@job-tracker/shared';
import type { AuthService } from './service';

export function authRoutes(app: FastifyInstance, auth: AuthService) {
  app.post('/auth/register', async (req, reply) => {
    const body = registerBodySchema.parse(req.body);
    return reply.code(201).send(await auth.register(body));
  });

  app.post('/auth/login', async (req) => {
    const body = loginBodySchema.parse(req.body);
    return auth.login(body.email, body.password);
  });

  app.post('/auth/refresh', async (req) => {
    const body = refreshBodySchema.parse(req.body);
    return auth.refresh(body.refreshToken);
  });

  app.post('/auth/logout', async (req, reply) => {
    const body = refreshBodySchema.parse(req.body);
    await auth.logout(body.refreshToken);
    return reply.code(204).send();
  });
}
