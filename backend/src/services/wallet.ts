import { changes, num, rows, selectOne, stmt, text, type Row } from '../lib/d1';
import {
  InsufficientBalanceError,
  InvalidAmountError,
  PaymentsNotConfiguredError,
  SignatureVerificationError,
  TransactionNotFoundError,
} from './errors';
import type { Env } from '../types';

/**
 * Port of wallet_service.py. A `wallets` row per user plus an append-only
 * `wallet_transactions` ledger.
 *
 * `wallets.balance` is a materialised aggregate of that ledger, never an
 * independent number: every path that writes a transaction re-derives the
 * balance in the same statement batch, and a batch is one D1 transaction. That
 * is what makes "check the balance, then deduct it" safe here -- two purchases
 * racing can't both pass the check, because the check is a WHERE clause on the
 * insert rather than a read in application code.
 */

const RAZORPAY_ORDERS_URL = 'https://api.razorpay.com/v1/orders';

const TRANSACTION_COLUMNS = `transaction_id, uid, amount, status, razorpay_order_id,
                             razorpay_payment_id, reference, created_at`;

/**
 * Rewrites the cached balance from the ledger and hands back the new value.
 * Binds `uid` twice: once for the sum, once for the row being updated.
 */
const RECOMPUTE_BALANCE_SQL = `
  UPDATE wallets
     SET balance = ROUND(
           (SELECT COALESCE(SUM(amount), 0)
              FROM wallet_transactions
             WHERE uid = ? AND status = 'success'), 2)
   WHERE uid = ?
  RETURNING balance`;

const ENSURE_WALLET_SQL =
  'INSERT INTO wallets (uid, balance) VALUES (?, 0) ON CONFLICT (uid) DO NOTHING';

/** Python's round(x, 2), used to keep float drift out of stored amounts. */
function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

function isConfigured(env: Env): boolean {
  return Boolean(env.RAZORPAY_KEY_ID) && Boolean(env.RAZORPAY_KEY_SECRET);
}

function newTransactionId(): string {
  return crypto.randomUUID().replace(/-/g, '');
}

/** Reads the balance out of a RECOMPUTE_BALANCE_SQL result. */
function balanceFrom(result: D1Result<Row>): number {
  return num(rows(result)[0]?.balance);
}

export async function getBalance(db: D1Database, uid: string): Promise<number> {
  const row = await selectOne(db, 'SELECT balance FROM wallets WHERE uid = ?', uid);
  return row ? num(row.balance) : 0;
}

/**
 * Deducts `amount` for a completed purchase. Throws InsufficientBalanceError,
 * which callers must treat as a hard stop rather than retrying.
 */
export async function debitWallet(
  db: D1Database,
  uid: string,
  amount: number,
  reference: string,
): Promise<number> {
  if (amount <= 0) throw new InvalidAmountError();

  // The ledger row is only written if the wallet can cover it. The tiny epsilon
  // is the same guard the Python version had: accumulated float error
  // (999.9999999999999 vs 1000) must not block a purchase the user can afford.
  const [inserted, recomputed] = await db.batch<Row>([
    stmt(
      db,
      `INSERT INTO wallet_transactions (${TRANSACTION_COLUMNS})
       SELECT ?, ?, ?, 'success', NULL, NULL, ?, ?
         FROM wallets
        WHERE uid = ? AND balance + 1e-6 >= ?`,
      newTransactionId(),
      uid,
      -round2(amount),
      reference,
      new Date().toISOString(),
      uid,
      amount,
    ),
    stmt(db, RECOMPUTE_BALANCE_SQL, uid, uid),
  ]);

  if (changes(inserted) === 0) {
    // No wallet row, or not enough in it -- both mean the same thing here.
    throw new InsufficientBalanceError(amount, await getBalance(db, uid));
  }

  return balanceFrom(recomputed);
}

/**
 * Returns money to the wallet without involving Razorpay -- used to roll back a
 * debit when the order it paid for could not be persisted.
 */
export async function creditWallet(
  db: D1Database,
  uid: string,
  amount: number,
  reference: string,
): Promise<number> {
  if (amount <= 0) throw new InvalidAmountError();

  const [, , recomputed] = await db.batch<Row>([
    stmt(db, ENSURE_WALLET_SQL, uid),
    stmt(
      db,
      `INSERT INTO wallet_transactions (${TRANSACTION_COLUMNS})
       VALUES (?, ?, ?, 'success', NULL, NULL, ?, ?)`,
      newTransactionId(),
      uid,
      round2(amount),
      reference,
      new Date().toISOString(),
    ),
    stmt(db, RECOMPUTE_BALANCE_SQL, uid, uid),
  ]);

  return balanceFrom(recomputed);
}

export async function createRechargeOrder(
  db: D1Database,
  env: Env,
  uid: string,
  amount: number,
): Promise<{ transactionId: string; razorpayOrderId: string; amount: number }> {
  if (amount <= 0) throw new InvalidAmountError();
  if (!isConfigured(env)) throw new PaymentsNotConfiguredError();

  const amountInPaise = Math.round(amount * 100);
  const transactionId = newTransactionId();

  const response = await fetch(RAZORPAY_ORDERS_URL, {
    method: 'POST',
    headers: {
      authorization: `Basic ${btoa(`${env.RAZORPAY_KEY_ID}:${env.RAZORPAY_KEY_SECRET}`)}`,
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      amount: amountInPaise,
      currency: 'INR',
      receipt: transactionId,
    }),
    signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok) {
    throw new Error(`Razorpay order creation failed (${response.status}): ${await response.text()}`);
  }
  const order = (await response.json()) as { id: string };

  // Recorded as 'created', which the balance sum ignores -- a pending recharge is
  // not money the user has yet. Its own row, so a concurrent recharge cannot
  // drop this one.
  await db.batch([
    stmt(db, ENSURE_WALLET_SQL, uid),
    stmt(
      db,
      `INSERT INTO wallet_transactions (${TRANSACTION_COLUMNS})
       VALUES (?, ?, ?, 'created', ?, NULL, NULL, ?)`,
      transactionId,
      uid,
      amount,
      order.id,
      new Date().toISOString(),
    ),
  ]);

  return { transactionId, razorpayOrderId: order.id, amount };
}

/** HMAC-SHA256 hex digest, replacing Python's hmac/hashlib via WebCrypto. */
async function hmacSha256Hex(secret: string, message: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const signature = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(message));
  return [...new Uint8Array(signature)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** Length-independent comparison, standing in for hmac.compare_digest. */
function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export async function confirmRecharge(
  db: D1Database,
  env: Env,
  uid: string,
  input: {
    transactionId: string;
    razorpayOrderId: string;
    razorpayPaymentId: string;
    razorpaySignature: string;
  },
): Promise<number> {
  if (!isConfigured(env)) throw new PaymentsNotConfiguredError();

  const expected = await hmacSha256Hex(
    env.RAZORPAY_KEY_SECRET,
    `${input.razorpayOrderId}|${input.razorpayPaymentId}`,
  );
  if (!timingSafeEqual(expected, input.razorpaySignature)) {
    throw new SignatureVerificationError();
  }

  // Matched on razorpay_order_id as well as the transaction id: the signature
  // only proves that *some* Razorpay order was paid, so without this a valid
  // signature from a cheap order could be replayed to settle an expensive
  // pending one.
  const transaction = await selectOne(
    db,
    `SELECT status FROM wallet_transactions
      WHERE transaction_id = ? AND uid = ? AND razorpay_order_id = ?`,
    input.transactionId,
    uid,
    input.razorpayOrderId,
  );
  if (!transaction) throw new TransactionNotFoundError();

  // Razorpay can deliver the same confirmation twice; the status guard in the
  // UPDATE is what makes crediting happen exactly once.
  if (text(transaction.status) === 'success') return getBalance(db, uid);

  const [, recomputed] = await db.batch<Row>([
    stmt(
      db,
      `UPDATE wallet_transactions
          SET status = 'success', razorpay_payment_id = ?
        WHERE transaction_id = ? AND uid = ? AND status != 'success'`,
      input.razorpayPaymentId,
      input.transactionId,
      uid,
    ),
    stmt(db, RECOMPUTE_BALANCE_SQL, uid, uid),
  ]);

  return balanceFrom(recomputed);
}
