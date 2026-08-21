import { Hono } from 'hono';
import { z } from 'zod';

import { AddressNotFoundError, EmptyCartError, InsufficientBalanceError } from '../services/errors';
import { listOrders, placeOrder } from '../services/order';
import { requireUser } from '../lib/auth';
import { as503, httpError } from '../lib/http';
import { parseBody } from '../lib/validate';
import type { AppBindings } from '../types';

/** Port of order.py. */

export const orderRoutes = new Hono<AppBindings>();

orderRoutes.use('/orders', requireUser);
orderRoutes.use('/orders/*', requireUser);

const placeOrderSchema = z.object({ addressId: z.string() });

orderRoutes.post('/orders/place', async (c) => {
  const payload = await parseBody(c, placeOrderSchema);

  const result = await as503('Could not place your order', async () => {
    try {
      return await placeOrder(c.get('db'), c.get('user').uid, payload.addressId);
    } catch (err) {
      if (err instanceof EmptyCartError) {
        throw httpError(400, "Your cart is empty, so there's nothing to order.");
      }
      if (err instanceof AddressNotFoundError) {
        throw httpError(
          404,
          "We couldn't find that delivery address. Please choose or add one again.",
        );
      }
      if (err instanceof InsufficientBalanceError) {
        throw httpError(
          402,
          `Your wallet balance (₹${err.available.toFixed(2)}) is less than the order ` +
            `total (₹${err.required.toFixed(2)}). Please add more money to your wallet.`,
        );
      }
      throw err;
    }
  });

  // walletBalance is reported alongside the order, not inside it.
  const { walletBalance, ...order } = result;
  return c.json({ order, walletBalance });
});

orderRoutes.get('/orders', async (c) => {
  const orders = await as503('Could not reach the database', () =>
    listOrders(c.get('db'), c.get('user').uid),
  );
  return c.json({ orders });
});
