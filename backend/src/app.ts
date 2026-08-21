import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { HTTPException } from 'hono/http-exception';

import { addressRoutes } from './routes/address';
import { cartRoutes } from './routes/cart';
import { catalogRoutes } from './routes/catalog';
import { healthRoutes } from './routes/health';
import { orderRoutes } from './routes/order';
import { ticketRoutes } from './routes/ticket';
import { userRoutes } from './routes/users';
import { walletRoutes } from './routes/wallet';
import { errorMessage } from './lib/http';
import type { AppBindings } from './types';

/**
 * The FastAPI app from app/main.py, rebuilt on Hono. Route paths, request
 * shapes and response shapes are unchanged, so the mobile app only needs its
 * API_BASE_URL repointed.
 */
export function createApp() {
  const app = new Hono<AppBindings>();

  app.use('*', async (c, next) => {
    const origins = c.env.CORS_ORIGINS ?? '*';
    const list = origins
      .split(',')
      .map((origin) => origin.trim())
      .filter(Boolean);
    const allowAll = list.includes('*') || list.length === 0;

    return cors({
      origin: allowAll ? '*' : list,
      allowMethods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowHeaders: ['Authorization', 'Content-Type'],
      // A wildcard origin and credentials are mutually exclusive per the CORS
      // spec, so credentials are only offered when origins are explicit.
      credentials: !allowAll,
    })(c, next);
  });

  // Hand every route the D1 binding, so route and service code never reads
  // `c.env` for the database directly.
  app.use('*', async (c, next) => {
    c.set('db', c.env.DB);
    await next();
  });

  app.route('/', healthRoutes);
  app.route('/', userRoutes);
  app.route('/', catalogRoutes);
  app.route('/', cartRoutes);
  app.route('/', addressRoutes);
  app.route('/', walletRoutes);
  app.route('/', orderRoutes);
  app.route('/', ticketRoutes);

  // Keep the `{"detail": ...}` envelope on every error path, including ones the
  // Python app would have returned as a bare 500.
  app.notFound((c) => c.json({ detail: 'Not Found' }, 404));

  app.onError((err, c) => {
    if (err instanceof HTTPException) return err.getResponse();
    console.error('Unhandled error:', err);
    return c.json({ detail: `Internal server error: ${errorMessage(err)}` }, 500);
  });

  return app;
}
