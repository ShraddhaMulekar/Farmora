/**
 * One-time export of the MongoDB data into SQL that Cloudflare D1 can load.
 *
 *   npm run db:migrate-from-mongo
 *
 * It reads MONGODB_URI / MONGODB_DB_NAME from backend/.env, connects read-only,
 * and writes numbered .sql files into ./d1-import/. Nothing is written to Mongo
 * and nothing is sent to Cloudflare -- you review the files, then apply them
 * with wrangler (the exact commands are printed at the end).
 *
 * Every statement is INSERT OR IGNORE against a natural key, so applying the
 * files twice imports each row once.
 */

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { MongoClient } from 'mongodb';

const BACKEND_DIR = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const OUT_DIR = join(BACKEND_DIR, 'd1-import');

// --- .env (no dotenv dependency for a script that runs once) ---------------

function readEnv() {
  const env = {};
  let raw;
  try {
    raw = readFileSync(join(BACKEND_DIR, '.env'), 'utf8');
  } catch {
    return env;
  }
  for (const line of raw.split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/);
    if (!match) continue;
    env[match[1]] = match[2].trim().replace(/^["'](.*)["']$/, '$1');
  }
  return env;
}

// --- SQL literals ---------------------------------------------------------

function sql(value) {
  if (value === null || value === undefined) return 'NULL';
  if (typeof value === 'boolean') return value ? '1' : '0';
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) return 'NULL';
    return String(value);
  }
  if (value instanceof Date) return `'${value.toISOString()}'`;
  return `'${String(value).replace(/'/g, "''")}'`;
}

/** At most this many rows per statement, and at most this many characters. */
const MAX_ROWS_PER_STATEMENT = 200;
// D1 rejects an over-long statement with SQLITE_TOOBIG, and a row here can be
// large: `users.photo_base64` holds a base64 avatar. Batching by row count alone
// is not enough -- twelve users with photos already blew the limit.
const MAX_CHARS_PER_STATEMENT = 48_000;

function insert(table, columns, rows) {
  // A file with no statement at all is an error to `wrangler d1 execute`, so an
  // empty table still gets something valid and inert to run.
  if (rows.length === 0) {
    return `-- ${table}: nothing to import\nSELECT 1;\n`;
  }

  const head = `INSERT OR IGNORE INTO ${table} (${columns.join(', ')}) VALUES`;
  const statements = [];
  let batch = [];
  let size = 0;

  const flush = () => {
    if (batch.length > 0) statements.push(`${head}\n${batch.join(',\n')};`);
    batch = [];
    size = 0;
  };

  for (const row of rows) {
    const value = `  (${row.map(sql).join(', ')})`;
    if (
      batch.length > 0 &&
      (batch.length >= MAX_ROWS_PER_STATEMENT || size + value.length > MAX_CHARS_PER_STATEMENT)
    ) {
      flush();
    }
    // A single row over the limit gets a statement to itself; nothing more can
    // be done about it here, and it will at least fail on its own.
    if (value.length > MAX_CHARS_PER_STATEMENT) {
      warn(`${table}: one row is ${value.length} characters and may exceed D1's limit`);
    }
    batch.push(value);
    size += value.length + 2;
  }
  flush();

  return `${statements.join('\n\n')}\n`;
}

// --- value coercion (Mongo documents are untyped) -------------------------

const str = (value, fallback = '') =>
  value === null || value === undefined ? fallback : String(value);
const strOrNull = (value) => (value === null || value === undefined ? null : String(value));
const numOrNull = (value) => {
  if (value === null || value === undefined) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
};
const num = (value, fallback = 0) => numOrNull(value) ?? fallback;
const iso = (value, fallback) => {
  if (value instanceof Date) return value.toISOString();
  if (typeof value === 'string' && value !== '') return value;
  return fallback;
};
const round2 = (value) => Math.round(value * 100) / 100;
const arrayOf = (value) => (Array.isArray(value) ? value : []);
const jsonOrNull = (value) =>
  value && typeof value === 'object' && Object.keys(value).length > 0
    ? JSON.stringify(value)
    : null;

// --- collection -> table --------------------------------------------------

const MIGRATION_START = new Date().toISOString();

async function docs(db, name) {
  return db.collection(name).find({}).toArray();
}

function products(all) {
  const rows = [];
  for (const doc of all) {
    const productId = strOrNull(doc.productId);
    if (!productId) {
      warn(`products: skipping ${doc._id} -- no productId`);
      continue;
    }
    rows.push([
      productId,
      str(doc.name),
      str(doc.description),
      num(doc.price),
      str(doc.quantity),
      str(doc.category),
      str(doc.image),
      numOrNull(doc.stock),
    ]);
  }
  return insert(
    'products',
    ['product_id', 'name', 'description', 'price', 'quantity', 'category', 'image', 'stock'],
    rows,
  );
}

function banners(all) {
  const rows = all
    .filter((doc) => strOrNull(doc.bannerId))
    .map((doc) => [
      str(doc.bannerId),
      str(doc.title),
      str(doc.image),
      // Mongo's query was `{isActive: {$ne: false}}` -- a missing flag counted
      // as active, so only an explicit false becomes 0.
      doc.isActive === false ? 0 : 1,
    ]);
  return insert('banners', ['banner_id', 'title', 'image', 'is_active'], rows);
}

function offers(all) {
  const rows = all
    .filter((doc) => strOrNull(doc.offerId))
    .map((doc) => [str(doc.offerId), str(doc.title), str(doc.description)]);
  return insert('offers', ['offer_id', 'title', 'description'], rows);
}

/**
 * `photo_base64` holds a base64 avatar, and one of them is over 100KB -- which
 * D1 rejects as SQLITE_TOOBIG however few rows the statement carries. Those are
 * inserted without the photo and then appended in chunks.
 *
 * The append sequence starts by resetting the column, so re-applying the file
 * rebuilds the same value instead of doubling it.
 */
const PHOTO_CHUNK = 30_000;

function users(all) {
  const rows = [];
  const photoStatements = [];

  for (const doc of all) {
    const uid = str(doc._id);
    const photo = strOrNull(doc.photo_base64);
    const oversized = photo !== null && photo.length > PHOTO_CHUNK;

    rows.push([
      uid,
      strOrNull(doc.email),
      strOrNull(doc.display_name),
      strOrNull(doc.phone_number),
      strOrNull(doc.referral_code),
      oversized ? null : photo,
      iso(doc.created_at, MIGRATION_START),
    ]);

    if (!oversized) continue;

    const chunks = Math.ceil(photo.length / PHOTO_CHUNK);
    console.log(`    ${uid}: avatar is ${photo.length} chars, appending in ${chunks} chunks`);
    photoStatements.push(`UPDATE users SET photo_base64 = '' WHERE uid = ${sql(uid)};`);
    for (let i = 0; i < photo.length; i += PHOTO_CHUNK) {
      photoStatements.push(
        `UPDATE users SET photo_base64 = photo_base64 || ${sql(photo.slice(i, i + PHOTO_CHUNK))}` +
          ` WHERE uid = ${sql(uid)};`,
      );
    }
  }

  const body = insert(
    'users',
    ['uid', 'email', 'display_name', 'phone_number', 'referral_code', 'photo_base64', 'created_at'],
    rows,
  );

  if (photoStatements.length === 0) return body;
  return `${body}\n-- Avatars too large for a single INSERT, appended chunk by chunk.\n${photoStatements.join('\n')}\n`;
}

function addresses(all) {
  const rows = [];
  for (const doc of all) {
    const uid = str(doc._id);
    // Array position is the display order, and the file is written in that
    // order, so `seq` (AUTOINCREMENT) reproduces it.
    for (const address of arrayOf(doc.addresses)) {
      const addressId = strOrNull(address.addressId);
      if (!addressId) {
        warn(`addresses: skipping an entry for ${uid} -- no addressId`);
        continue;
      }
      rows.push([
        addressId,
        uid,
        str(address.formattedAddress),
        str(address.apartment),
        strOrNull(address.towerBlock),
        str(address.houseNumber),
        strOrNull(address.floor),
        str(address.street),
        strOrNull(address.city),
        strOrNull(address.state),
        strOrNull(address.landmark),
        str(address.contactNumber),
        str(address.contactName),
        numOrNull(address.latitude),
        numOrNull(address.longitude),
      ]);
    }
  }
  return insert(
    'addresses',
    [
      'address_id',
      'uid',
      'formatted_address',
      'apartment',
      'tower_block',
      'house_number',
      'floor',
      'street',
      'city',
      'state',
      'landmark',
      'contact_number',
      'contact_name',
      'latitude',
      'longitude',
    ],
    rows,
  );
}

function cartItems(all) {
  const rows = [];
  for (const doc of all) {
    const uid = str(doc._id);
    const seen = new Set();
    for (const item of arrayOf(doc.items)) {
      const productId = strOrNull(item.productId);
      if (!productId) continue;
      // The new schema has UNIQUE(uid, product_id). A legacy cart holding the
      // same product twice would silently lose a line to INSERT OR IGNORE, so
      // say so instead.
      if (seen.has(productId)) {
        warn(`cart_items: ${uid} has a duplicate line for ${productId} -- keeping the first`);
        continue;
      }
      seen.add(productId);
      rows.push([
        uid,
        productId,
        num(item.quantity),
        str(item.frequency, 'Buy Once'),
        strOrNull(item.deliveryDate),
        jsonOrNull(item.customQuantities),
        numOrNull(item.intervalDays),
        item.isPaused === true ? 1 : 0,
      ]);
    }
  }
  return insert(
    'cart_items',
    [
      'uid',
      'product_id',
      'quantity',
      'frequency',
      'delivery_date',
      'custom_quantities',
      'interval_days',
      'is_paused',
    ],
    rows,
  );
}

/**
 * Wallets need care. In the new schema `balance` is derived: the API rewrites it
 * as the sum of every 'success' transaction on the next write. Mongo's balance
 * was maintained independently, so if the two disagree today (a hand-edited
 * balance, a transaction list that predates the ledger, a lost write) the first
 * purchase after the migration would silently move the user's money.
 *
 * So the difference is imported as its own adjusting transaction. The balance
 * then equals the ledger sum by construction and stays what the user sees.
 */
function wallets(all) {
  const walletRows = [];
  const transactionRows = [];

  for (const doc of all) {
    const uid = str(doc._id);
    const balance = round2(num(doc.balance));
    walletRows.push([uid, balance]);

    let successSum = 0;
    for (const transaction of arrayOf(doc.transactions)) {
      const transactionId = strOrNull(transaction.transactionId);
      if (!transactionId) {
        warn(`wallet_transactions: skipping an entry for ${uid} -- no transactionId`);
        continue;
      }
      const status = str(transaction.status, 'success');
      const amount = round2(num(transaction.amount));
      if (status === 'success') successSum = round2(successSum + amount);

      transactionRows.push([
        transactionId,
        uid,
        amount,
        status,
        strOrNull(transaction.razorpayOrderId),
        strOrNull(transaction.razorpayPaymentId),
        strOrNull(transaction.reference),
        iso(transaction.createdAt, MIGRATION_START),
      ]);
    }

    const drift = round2(balance - successSum);
    if (Math.abs(drift) >= 0.01) {
      warn(
        `wallets: ${uid} balance ${balance} != ledger ${successSum}; ` +
          `adding a ${drift} opening-balance transaction so the two agree`,
      );
      transactionRows.push([
        // Deterministic id, so re-applying the file cannot double the adjustment.
        `migration_opening_${uid}`,
        uid,
        drift,
        'success',
        null,
        null,
        'mongo_migration_opening_balance',
        MIGRATION_START,
      ]);
    }
  }

  return {
    wallets: insert('wallets', ['uid', 'balance'], walletRows),
    transactions: insert(
      'wallet_transactions',
      [
        'transaction_id',
        'uid',
        'amount',
        'status',
        'razorpay_order_id',
        'razorpay_payment_id',
        'reference',
        'created_at',
      ],
      transactionRows,
    ),
  };
}

function orders(all) {
  const orderRows = [];
  const itemRows = [];

  for (const doc of all) {
    const orderId = str(doc._id);
    orderRows.push([
      orderId,
      str(doc.uid),
      JSON.stringify(doc.address ?? {}),
      num(doc.subtotal),
      num(doc.total),
      str(doc.paymentMethod, 'wallet'),
      str(doc.status, 'placed'),
      iso(doc.createdAt, MIGRATION_START),
    ]);

    const seen = new Set();
    for (const item of arrayOf(doc.items)) {
      const productId = strOrNull(item.productId);
      if (!productId) continue;
      if (seen.has(productId)) {
        warn(`order_items: order ${orderId} lists ${productId} twice -- keeping the first`);
        continue;
      }
      seen.add(productId);
      itemRows.push([
        orderId,
        productId,
        str(item.name),
        num(item.price),
        num(item.quantity),
        str(item.frequency, 'Buy Once'),
        strOrNull(item.deliveryDate),
      ]);
    }
  }

  return {
    orders: insert(
      'orders',
      [
        'order_id',
        'uid',
        'address_json',
        'subtotal',
        'total',
        'payment_method',
        'status',
        'created_at',
      ],
      orderRows,
    ),
    items: insert(
      'order_items',
      ['order_id', 'product_id', 'name', 'price', 'quantity', 'frequency', 'delivery_date'],
      itemRows,
    ),
  };
}

function tickets(all) {
  const rows = [];
  for (const doc of all) {
    const uid = str(doc._id);
    for (const ticket of arrayOf(doc.tickets)) {
      const ticketId = strOrNull(ticket.ticketId);
      if (!ticketId) {
        warn(`tickets: skipping an entry for ${uid} -- no ticketId`);
        continue;
      }
      rows.push([
        ticketId,
        uid,
        str(ticket.subject),
        str(ticket.message),
        str(ticket.status, 'open'),
        iso(ticket.createdAt, MIGRATION_START),
      ]);
    }
  }
  return insert(
    'tickets',
    ['ticket_id', 'uid', 'subject', 'message', 'status', 'created_at'],
    rows,
  );
}

// --- driver ---------------------------------------------------------------

const warnings = [];
function warn(message) {
  warnings.push(message);
  console.warn(`  ! ${message}`);
}

function write(name, body) {
  const path = join(OUT_DIR, name);
  writeFileSync(
    path,
    `-- Generated by scripts/migrate-mongo-to-d1.mjs on ${MIGRATION_START}\n` +
      '-- Apply with: npx wrangler d1 execute east85-db --remote --file=' +
      `./d1-import/${name}\n\n${body}`,
    'utf8',
  );
  const statements = (body.match(/INSERT OR IGNORE/g) ?? []).length;
  const rowCount = (body.match(/^ {2}\(/gm) ?? []).length;
  console.log(
    statements === 0
      ? `  wrote d1-import/${name} (nothing to import)`
      : `  wrote d1-import/${name} (${rowCount} row(s) in ${statements} statement(s))`,
  );
  return name;
}

async function main() {
  const env = readEnv();
  const uri = process.env.MONGODB_URI ?? env.MONGODB_URI;
  const dbName = process.env.MONGODB_DB_NAME ?? env.MONGODB_DB_NAME;

  if (!uri || !dbName) {
    console.error('MONGODB_URI and MONGODB_DB_NAME must be set in backend/.env');
    process.exit(1);
  }

  console.log(`Reading ${dbName} ...`);
  const client = new MongoClient(uri, { serverSelectionTimeoutMS: 15_000 });
  await client.connect();

  let files;
  try {
    const db = client.db(dbName);
    const [
      productDocs,
      bannerDocs,
      offerDocs,
      userDocs,
      addressDocs,
      cartDocs,
      walletDocs,
      orderDocs,
      ticketDocs,
    ] = await Promise.all(
      [
        'products',
        'banners',
        'offers',
        'users',
        'addresses',
        'carts',
        'wallets',
        'orders',
        'tickets',
      ].map((name) => docs(db, name)),
    );

    mkdirSync(OUT_DIR, { recursive: true });

    const walletSql = wallets(walletDocs);
    const orderSql = orders(orderDocs);

    // Numbered because order matters: a foreign key points from
    // wallet_transactions to wallets and from order_items to orders.
    files = [
      write('01-products.sql', products(productDocs)),
      write('02-banners.sql', banners(bannerDocs)),
      write('03-offers.sql', offers(offerDocs)),
      write('04-users.sql', users(userDocs)),
      write('05-addresses.sql', addresses(addressDocs)),
      write('06-cart-items.sql', cartItems(cartDocs)),
      write('07-wallets.sql', walletSql.wallets),
      write('08-wallet-transactions.sql', walletSql.transactions),
      write('09-orders.sql', orderSql.orders),
      write('10-order-items.sql', orderSql.items),
      write('11-tickets.sql', tickets(ticketDocs)),
    ];
  } finally {
    await client.close();
  }

  console.log(`\n${warnings.length} warning(s).`);
  console.log('\nReview the files, then apply them in this order:\n');
  console.log('  # PowerShell');
  console.log(
    '  Get-ChildItem ./d1-import/*.sql | Sort-Object Name | ForEach-Object { ' +
      'npx wrangler d1 execute east85-db --remote --file=$_.FullName }\n',
  );
  console.log('  # sh');
  console.log(
    '  for f in ./d1-import/*.sql; do npx wrangler d1 execute east85-db --remote --file="$f"; done\n',
  );
  console.log(`(${files.length} files. Drop --remote to load the local dev database instead.)`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
