import { createMiddleware } from 'hono/factory';

import { verifyIdToken } from './firebase';
import { httpError } from './http';
import type { AppBindings } from '../types';

/**
 * The equivalent of `Depends(get_current_user)` in the Python app: requires an
 * `Authorization: Bearer <Firebase ID token>` header and puts the decoded
 * claims on the context. Error messages are kept identical to app/core/security.py
 * so client-facing copy doesn't change.
 */
export const requireUser = createMiddleware<AppBindings>(async (c, next) => {
  const header = c.req.header('authorization');
  const token = header?.match(/^Bearer\s+(.+)$/i)?.[1]?.trim();

  if (!token) {
    throw httpError(
      401,
      "Missing bearer token. Send 'Authorization: Bearer <Firebase ID token>'.",
      { 'WWW-Authenticate': 'Bearer' },
    );
  }

  c.set('user', await verifyIdToken(c.env, token));
  await next();
});
