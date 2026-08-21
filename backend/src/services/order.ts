import { jsonOrNull, num, rows, stmt, text, textOrNull, type Row } from '../lib/d1';
import { listAddresses, type Address } from './address';
import { getCart, type CartItem } from './cart';
import { getProductsByIds } from './catalog';
import { AddressNotFoundError, EmptyCartError } from './errors';
import { creditWallet, debitWallet } from './wallet';

/** Port of order_service.py. An `orders` row plus its `order_items` children. */

export interface OrderItem {
  productId: string;
  name: string;
  price: number;
  quantity: number;
  frequency: string;
  deliveryDate: string | null;
}

export interface Order {
  orderId: string;
  items: OrderItem[];
  address: Address;
  subtotal: number;
  total: number;
  paymentMethod: string;
  status: string;
  createdAt: string;
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

function toOrderItem(row: Row): OrderItem {
  return {
    productId: text(row.product_id),
    name: text(row.name),
    price: num(row.price),
    quantity: num(row.quantity),
    frequency: text(row.frequency, 'Buy Once'),
    deliveryDate: textOrNull(row.delivery_date),
  };
}

async function buildOrderItems(
  db: D1Database,
  cartItems: CartItem[],
): Promise<{ items: OrderItem[]; subtotal: number }> {
  // One query for the whole cart. The Mongo version issued a findOne per line
  // item because that was the only way to price them; here a single IN clause
  // does it, so cart size stops affecting checkout latency.
  const products = await getProductsByIds(
    db,
    cartItems.map((item) => item.productId),
  );

  const items: OrderItem[] = [];
  let subtotal = 0;
  for (const item of cartItems) {
    const product = products.get(item.productId);
    // The product was removed after being added to the cart -- skip it rather
    // than failing the whole order, but never silently charge for something we
    // can no longer price.
    if (!product) continue;
    subtotal = round2(subtotal + round2(product.price * item.quantity));
    items.push({
      productId: item.productId,
      name: product.name,
      price: product.price,
      quantity: item.quantity,
      frequency: item.frequency,
      deliveryDate: item.deliveryDate,
    });
  }

  return { items, subtotal };
}

export async function placeOrder(
  db: D1Database,
  uid: string,
  addressId: string,
): Promise<Order & { walletBalance: number }> {
  const [cartItems, addresses] = await Promise.all([getCart(db, uid), listAddresses(db, uid)]);

  if (cartItems.length === 0) throw new EmptyCartError();

  const address = addresses.find((item) => item.addressId === addressId);
  if (!address) throw new AddressNotFoundError();

  const { items, subtotal } = await buildOrderItems(db, cartItems);
  // Every item in the cart referenced a product that no longer exists.
  if (items.length === 0) throw new EmptyCartError();

  const total = subtotal;

  // Debit first -- if the balance is short, nothing else has been touched yet.
  const newBalance = await debitWallet(db, uid, total, 'order_payment');

  const orderId = crypto.randomUUID().replace(/-/g, '');
  const createdAt = new Date().toISOString();

  try {
    // The order, its line items and emptying the cart are one transaction, so a
    // half-written order is not a state this can end up in.
    await db.batch([
      stmt(
        db,
        `INSERT INTO orders (
           order_id, uid, address_json, subtotal, total, payment_method, status, created_at
         ) VALUES (?, ?, ?, ?, ?, 'wallet', 'placed', ?)`,
        orderId,
        uid,
        JSON.stringify(address),
        subtotal,
        total,
        createdAt,
      ),
      ...items.map((item) =>
        stmt(
          db,
          `INSERT INTO order_items (
             order_id, product_id, name, price, quantity, frequency, delivery_date
           ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
          orderId,
          item.productId,
          item.name,
          item.price,
          item.quantity,
          item.frequency,
          item.deliveryDate,
        ),
      ),
      stmt(db, 'DELETE FROM cart_items WHERE uid = ?', uid),
    ]);
  } catch (err) {
    // Refund immediately if the order couldn't be recorded -- the user's money
    // must never be stuck between "debited" and "recorded".
    await creditWallet(db, uid, total, 'order_payment_rollback');
    throw err;
  }

  return {
    orderId,
    items,
    address,
    subtotal,
    total,
    paymentMethod: 'wallet',
    status: 'placed',
    createdAt,
    walletBalance: newBalance,
  };
}

export async function listOrders(db: D1Database, uid: string): Promise<Order[]> {
  // Orders and their items in one batch, then stitched together here -- a join
  // would repeat every order's columns once per line item.
  const [orderResult, itemResult] = await db.batch<Row>([
    stmt(
      db,
      `SELECT order_id, address_json, subtotal, total, payment_method, status, created_at
         FROM orders
        WHERE uid = ?
        ORDER BY created_at DESC`,
      uid,
    ),
    stmt(
      db,
      `SELECT i.order_id, i.product_id, i.name, i.price, i.quantity, i.frequency, i.delivery_date
         FROM order_items i
         JOIN orders o ON o.order_id = i.order_id
        WHERE o.uid = ?
        ORDER BY i.seq`,
      uid,
    ),
  ]);

  const itemsByOrder = new Map<string, OrderItem[]>();
  for (const row of rows(itemResult)) {
    const orderId = text(row.order_id);
    const existing = itemsByOrder.get(orderId);
    if (existing) existing.push(toOrderItem(row));
    else itemsByOrder.set(orderId, [toOrderItem(row)]);
  }

  return rows(orderResult).map((row) => {
    const orderId = text(row.order_id);
    return {
      orderId,
      items: itemsByOrder.get(orderId) ?? [],
      // The address snapshot is stored whole; an order written before a column
      // existed would read back as null, so fall back to an empty object rather
      // than throwing while rendering order history.
      address: (jsonOrNull<Address>(row.address_json) ?? {}) as Address,
      subtotal: num(row.subtotal),
      total: num(row.total),
      paymentMethod: text(row.payment_method, 'wallet'),
      status: text(row.status),
      createdAt: text(row.created_at),
    };
  });
}
