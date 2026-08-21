import { Hono } from 'hono';
import { z } from 'zod';

import { UserNotFoundError } from '../services/errors';
import { createUser, deleteUser, getUserByUid, updateUser } from '../services/user';
import { requireUser } from '../lib/auth';
import { httpError } from '../lib/http';
import { nullToUndefined, parseBody } from '../lib/validate';
import type { AppBindings } from '../types';

/** Port of users.py. */

export const userRoutes = new Hono<AppBindings>();

userRoutes.use('/users', requireUser);
userRoutes.use('/users/*', requireUser);

const createUserSchema = z.object({
  display_name: z.string().nullish(),
  email: z.string().nullish(),
});

const updateUserSchema = z.object({
  display_name: z.string().nullish(),
  phone_number: z.string().nullish(),
  email: z.string().nullish(),
  photo_base64: z.string().nullish(),
});

const NO_PROFILE = 'No profile found for this account yet. Call POST /users first.';

userRoutes.post('/users', async (c) => {
  const payload = nullToUndefined(await parseBody(c, createUserSchema));
  const user = c.get('user');

  // The Firebase token is the source of truth for email/phone; the body only
  // supplies a display name and a fallback email.
  const { user: profile } = await createUser(
    c.get('db'),
    user.uid,
    user.email,
    user.phone_number,
    payload,
  );

  return c.json(profile);
});

userRoutes.get('/users/me', async (c) => {
  const profile = await getUserByUid(c.get('db'), c.get('user').uid);
  if (profile === null) throw httpError(404, NO_PROFILE);
  return c.json(profile);
});

userRoutes.put('/users/me', async (c) => {
  const payload = nullToUndefined(await parseBody(c, updateUserSchema));

  try {
    const profile = await updateUser(c.get('db'), c.get('user').uid, payload);
    return c.json(profile);
  } catch (err) {
    if (err instanceof UserNotFoundError) throw httpError(404, NO_PROFILE);
    throw err;
  }
});

userRoutes.delete('/users/me', async (c) => {
  await deleteUser(c.get('db'), c.env, c.get('user').uid);
  return c.body(null, 204);
});
