import { Hono } from 'hono';
import { z } from 'zod';

import {
  InvalidAmountError,
  PaymentsNotConfiguredError,
  SignatureVerificationError,
  TransactionNotFoundError,
} from '../services/errors';
import { confirmRecharge, createRechargeOrder, getBalance } from '../services/wallet';
import { requireUser } from '../lib/auth';
import { as503, httpError } from '../lib/http';
import { parseBody } from '../lib/validate';
import type { AppBindings } from '../types';

/** Port of wallet.py. */

export const walletRoutes = new Hono<AppBindings>();

walletRoutes.use('/wallet/*', requireUser);

const createOrderSchema = z.object({ amount: z.number() });

const confirmSchema = z.object({
  transactionId: z.string(),
  razorpayOrderId: z.string(),
  razorpayPaymentId: z.string(),
  razorpaySignature: z.string(),
});

walletRoutes.get('/wallet/balance', async (c) => {
  const balance = await as503('Could not reach the database', () =>
    getBalance(c.get('db'), c.get('user').uid),
  );
  return c.json({ balance });
});

walletRoutes.post('/wallet/recharge/order', async (c) => {
  const payload = await parseBody(c, createOrderSchema);

  const order = await as503('Could not create the payment order', async () => {
    try {
      return await createRechargeOrder(c.get('db'), c.env, c.get('user').uid, payload.amount);
    } catch (err) {
      if (err instanceof InvalidAmountError) {
        throw httpError(400, 'Recharge amount must be greater than zero.');
      }
      if (err instanceof PaymentsNotConfiguredError) {
        throw httpError(
          501,
          'Payments are not configured yet. Add RAZORPAY_KEY_ID and ' +
            'RAZORPAY_KEY_SECRET to the backend .env to enable wallet recharges.',
        );
      }
      throw err;
    }
  });

  return c.json({
    transactionId: order.transactionId,
    razorpayOrderId: order.razorpayOrderId,
    razorpayKeyId: c.env.RAZORPAY_KEY_ID,
    amount: order.amount,
    currency: 'INR',
  });
});

walletRoutes.post('/wallet/recharge/confirm', async (c) => {
  const payload = await parseBody(c, confirmSchema);

  const balance = await as503('Could not confirm the payment', async () => {
    try {
      return await confirmRecharge(c.get('db'), c.env, c.get('user').uid, payload);
    } catch (err) {
      if (err instanceof SignatureVerificationError) {
        throw httpError(400, 'Payment signature verification failed.');
      }
      if (err instanceof TransactionNotFoundError) {
        throw httpError(404, 'No matching recharge transaction was found.');
      }
      if (err instanceof PaymentsNotConfiguredError) {
        throw httpError(501, 'Payments are not configured yet.');
      }
      throw err;
    }
  });

  return c.json({ balance });
});
