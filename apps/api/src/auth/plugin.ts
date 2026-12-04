import type { FastifyReply, FastifyRequest } from 'fastify';
import fp from 'fastify-plugin';
import type { Role } from '@job-tracker/shared';
import { forbidden, unauthorized } from '../errors';
import type { AuthContext, TokenSigner } from './tokens';

declare module 'fastify' {
  interface FastifyRequest {
    /** Set by `app.authenticate`. Undefined on unauthenticated routes. */
    auth?: AuthContext;
  }
  interface FastifyInstance {
    authenticate: (req: FastifyRequest, reply: FastifyReply) => Promise<void>;
  }
}

export const authPlugin = fp<{ signer: TokenSigner }>(async (app, { signer }) => {
  app.decorateRequest('auth', undefined);

  app.decorate('authenticate', async (req: FastifyRequest) => {
    const header = req.headers.authorization;
    const token = header?.startsWith('Bearer ') ? header.slice(7) : undefined;
    if (!token) throw unauthorized();
    try {
      req.auth = await signer.verify(token);
    } catch {
      throw unauthorized('Invalid or expired token');
    }
  });
});

/** Use after `app.authenticate`: `preHandler: [app.authenticate, requireRole('owner')]`. */
export function requireRole(...roles: Role[]) {
  return async (req: FastifyRequest) => {
    if (!req.auth) throw unauthorized();
    if (!roles.includes(req.auth.role)) throw forbidden();
  };
}

/** For handlers: the auth context, guaranteed by `app.authenticate`. */
export function authOf(req: FastifyRequest): AuthContext {
  if (!req.auth) throw unauthorized();
  return req.auth;
}
