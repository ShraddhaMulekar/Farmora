import { Hono } from 'hono';
import { z } from 'zod';

import { addToCart, clearCart, getCart, removeItem, updateItem } from '../services/cart';
import { ItemNotFoundError, OutOfStockError, ProductNotFoundError } from '../services/errors';
import { requireUser } from '../lib/auth';
import { as503, httpError } from '../lib/http';
import { nullToUndefined, parseBody } from '../lib/validate';
import type { AppBindings } from '../types';

/**
 * Port of cart.py. Every route is authenticated and answers with the whole
 * cart. Domain errors are mapped inside the as503 wrapper: httpError produces an
 * HTTPException, which as503 passes through untouched, so only genuinely
 * unexpected failures become a 503 -- the same layering the FastAPI handlers had.
 */

export const cartRoutes = new Hono<AppBindings>();

cartRoutes.use('/cart', requireUser);
cartRoutes.use('/cart/*', requireUser);

const addToCartSchema = z.object({
  productId: z.string(),
  quantity: z.number().int().default(1),
  frequency: z.string().default('Buy Once'),
  deliveryDate: z.string().nullish(),
  customQuantities: z.record(z.string(), z.number()).nullish(),
  intervalDays: z.number().int().nullish(),
});

const updateCartItemSchema = z.object({
  quantity: z.number().int().nullish(),
  frequency: z.string().nullish(),
  deliveryDate: z.string().nullish(),
  customQuantities: z.record(z.string(), z.number()).nullish(),
  intervalDays: z.number().int().nullish(),
  isPaused: z.boolean().nullish(),
});

cartRoutes.post('/cart', async (c) => {
  const payload = nullToUndefined(await parseBody(c, addToCartSchema));

  const items = await as503('Could not reach the database', async () => {
    try {
      return await addToCart(c.get('db'), c.get('user').uid, payload);
    } catch (err) {
      if (err instanceof ProductNotFoundError) {
        throw httpError(404, `No product found with id '${payload.productId}'.`);
      }
      if (err instanceof OutOfStockError) {
        throw httpError(409, `'${payload.productId}' is out of stock.`);
      }
      throw err;
    }
  });

  return c.json({ items });
});

cartRoutes.get('/cart', async (c) => {
  const items = await as503('Could not reach the database', () =>
    getCart(c.get('db'), c.get('user').uid),
  );
  return c.json({ items });
});

cartRoutes.put('/cart/:productId', async (c) => {
  const productId = c.req.param('productId');
  const payload = nullToUndefined(await parseBody(c, updateCartItemSchema));

  const items = await as503('Could not reach the database', async () => {
    try {
      return await updateItem(c.get('db'), c.get('user').uid, productId, payload);
    } catch (err) {
      if (err instanceof ItemNotFoundError) {
        throw httpError(404, `'${productId}' is not in your cart.`);
      }
      throw err;
    }
  });

  return c.json({ items });
});

cartRoutes.delete('/cart/:productId', async (c) => {
  const productId = c.req.param('productId');

  const items = await as503('Could not reach the database', async () => {
    try {
      return await removeItem(c.get('db'), c.get('user').uid, productId);
    } catch (err) {
      if (err instanceof ItemNotFoundError) {
        throw httpError(404, `'${productId}' is not in your cart.`);
      }
      throw err;
    }
  });

  return c.json({ items });
});

cartRoutes.delete('/cart', async (c) => {
  const items = await as503('Could not reach the database', () =>
    clearCart(c.get('db'), c.get('user').uid),
  );
  return c.json({ items });
});
