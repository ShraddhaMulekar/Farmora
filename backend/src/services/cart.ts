import {
  bool,
  changes,
  jsonOrNull,
  num,
  numOrNull,
  rows,
  selectAll,
  selectOne,
  stmt,
  text,
  textOrNull,
  type Row,
} from '../lib/d1';
import { getProductById } from './catalog';
import { ItemNotFoundError, OutOfStockError, ProductNotFoundError } from './errors';

/** Port of cart_service.py. One row per (user, product), ordered by `seq`. */

export interface CartItem {
  productId: string;
  quantity: number;
  frequency: string;
  deliveryDate: string | null;
  customQuantities: Record<string, number> | null;
  intervalDays: number | null;
  isPaused: boolean;
}

const COLUMNS = `product_id, quantity, frequency, delivery_date, custom_quantities,
                 interval_days, is_paused`;

const LIST_SQL = `SELECT ${COLUMNS} FROM cart_items WHERE uid = ? ORDER BY seq`;

/**
 * Column defaults (`frequency`, `is_paused`) live in schema.sql now, where
 * Pydantic's CartItem used to hold them -- so a row written before a field
 * existed still reads back with the declared default rather than a missing key.
 */
function toItem(row: Row): CartItem {
  return {
    productId: text(row.product_id),
    quantity: num(row.quantity),
    frequency: text(row.frequency, 'Buy Once'),
    deliveryDate: textOrNull(row.delivery_date),
    customQuantities: jsonOrNull<Record<string, number>>(row.custom_quantities),
    intervalDays: numOrNull(row.interval_days),
    isPaused: bool(row.is_paused),
  };
}

export interface AddToCartInput {
  productId: string;
  quantity: number;
  frequency: string;
  deliveryDate?: string;
  customQuantities?: Record<string, number>;
  intervalDays?: number;
}

export async function addToCart(
  db: D1Database,
  uid: string,
  input: AddToCartInput,
): Promise<CartItem[]> {
  const product = await getProductById(db, input.productId);
  if (product === null) throw new ProductNotFoundError();
  if (product.stock !== null && product.stock <= 0) throw new OutOfStockError();

  // Adding a product already in the cart tops up the quantity and overwrites the
  // delivery preferences with whatever came in on this request -- `is_paused` is
  // deliberately left alone. As an upsert this is atomic, so two "add" requests
  // arriving together can no longer lose one of the two quantities the way a
  // read-modify-write of the whole cart could.
  const [, listed] = await db.batch<Row>([
    stmt(
      db,
      `INSERT INTO cart_items (
         uid, product_id, quantity, frequency, delivery_date, custom_quantities,
         interval_days, is_paused
       ) VALUES (?, ?, ?, ?, ?, ?, ?, 0)
       ON CONFLICT (uid, product_id) DO UPDATE SET
         quantity = cart_items.quantity + excluded.quantity,
         frequency = excluded.frequency,
         delivery_date = excluded.delivery_date,
         custom_quantities = excluded.custom_quantities,
         interval_days = excluded.interval_days`,
      uid,
      input.productId,
      input.quantity,
      input.frequency,
      input.deliveryDate ?? null,
      input.customQuantities ? JSON.stringify(input.customQuantities) : null,
      input.intervalDays ?? null,
    ),
    stmt(db, LIST_SQL, uid),
  ]);

  return rows(listed).map(toItem);
}

export async function getCart(db: D1Database, uid: string): Promise<CartItem[]> {
  return (await selectAll(db, LIST_SQL, uid)).map(toItem);
}

export interface UpdateCartItemInput {
  quantity?: number;
  frequency?: string;
  deliveryDate?: string;
  customQuantities?: Record<string, number>;
  intervalDays?: number;
  isPaused?: boolean;
}

export async function updateItem(
  db: D1Database,
  uid: string,
  productId: string,
  updates: UpdateCartItemInput,
): Promise<CartItem[]> {
  // Dropping to zero (or below) is how the client removes a line item.
  if (updates.quantity !== undefined && updates.quantity < 1) {
    return removeItem(db, uid, productId);
  }

  const assignments: string[] = [];
  const params: unknown[] = [];
  const set = (column: string, value: unknown) => {
    assignments.push(`${column} = ?`);
    params.push(value);
  };

  if (updates.quantity !== undefined) set('quantity', updates.quantity);
  if (updates.frequency !== undefined) set('frequency', updates.frequency);
  if (updates.deliveryDate !== undefined) set('delivery_date', updates.deliveryDate);
  if (updates.customQuantities !== undefined) {
    set('custom_quantities', JSON.stringify(updates.customQuantities));
  }
  if (updates.intervalDays !== undefined) set('interval_days', updates.intervalDays);
  if (updates.isPaused !== undefined) set('is_paused', updates.isPaused ? 1 : 0);

  // A request that supplies no changes still has to 404 for an item that isn't
  // in the cart, and still answers with the cart -- so check for the row rather
  // than building an UPDATE with an empty SET clause.
  if (assignments.length === 0) {
    const present = await selectOne(
      db,
      'SELECT 1 FROM cart_items WHERE uid = ? AND product_id = ?',
      uid,
      productId,
    );
    if (!present) throw new ItemNotFoundError();
    return getCart(db, uid);
  }

  const [updated, listed] = await db.batch<Row>([
    stmt(
      db,
      `UPDATE cart_items SET ${assignments.join(', ')} WHERE uid = ? AND product_id = ?`,
      ...params,
      uid,
      productId,
    ),
    stmt(db, LIST_SQL, uid),
  ]);

  if (changes(updated) === 0) throw new ItemNotFoundError();
  return rows(listed).map(toItem);
}

export async function removeItem(
  db: D1Database,
  uid: string,
  productId: string,
): Promise<CartItem[]> {
  const [deleted, listed] = await db.batch<Row>([
    stmt(db, 'DELETE FROM cart_items WHERE uid = ? AND product_id = ?', uid, productId),
    stmt(db, LIST_SQL, uid),
  ]);

  if (changes(deleted) === 0) throw new ItemNotFoundError();
  return rows(listed).map(toItem);
}

export async function clearCart(db: D1Database, uid: string): Promise<CartItem[]> {
  await db.prepare('DELETE FROM cart_items WHERE uid = ?').bind(uid).run();
  return [];
}
