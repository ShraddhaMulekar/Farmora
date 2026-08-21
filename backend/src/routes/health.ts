import { Hono } from 'hono';
import { z } from 'zod';

import { requireUser } from '../lib/auth';
import { emailExists, ensureAdminAccess, firebaseProjectId } from '../lib/firebase';
import { as503, errorMessage, httpError } from '../lib/http';
import { parseBody } from '../lib/validate';
import type { AppBindings } from '../types';

/** health.py, db_health.py, firebase_health.py, protected.py and auth.py. */

export const healthRoutes = new Hono<AppBindings>();

healthRoutes.get('/health', (c) => c.json({ status: 'ok' }));

healthRoutes.get('/health/db', async (c) => {
  try {
    // Cheapest statement that still proves the binding reaches a real database.
    await c.get('db').prepare('SELECT 1').first();
  } catch (err) {
    throw httpError(503, `Could not reach the database: ${errorMessage(err)}`);
  }
  return c.json({ status: 'ok', database: c.env.D1_DATABASE_NAME ?? 'unknown' });
});

healthRoutes.get('/health/firebase', async (c) => {
  const projectId = firebaseProjectId(c.env);
  try {
    await ensureAdminAccess(c.env);
  } catch (err) {
    throw httpError(
      503,
      `Firebase credentials are present but unusable: ${errorMessage(err)}`,
    );
  }
  return c.json({ status: 'ok', project_id: projectId });
});

healthRoutes.get('/protected/ping', requireUser, (c) => {
  const user = c.get('user');
  return c.json({
    message: 'You are authenticated.',
    uid: user.uid,
    email: user.email ?? null,
  });
});

const checkEmailSchema = z.object({ email: z.string() });

healthRoutes.post('/auth/check-email', async (c) => {
  const payload = await parseBody(c, checkEmailSchema);
  const exists = await as503('Could not check this email right now', () =>
    emailExists(c.env, payload.email),
  );
  return c.json({ exists });
});
