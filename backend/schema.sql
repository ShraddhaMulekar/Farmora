-- 85 East -- Cloudflare D1 schema (SQLite).
--
-- Apply it with:
--   npm run db:schema           -- the local dev database used by `wrangler dev`
--   npm run db:schema:remote    -- the deployed database
--
-- Every statement is IF NOT EXISTS, so re-running this file is safe and is the
-- intended way to add a new table later.
--
-- Naming: columns are snake_case here and mapped to the API's camelCase in
-- src/services/*.ts. The wire format the mobile app sees is unchanged.

-- ---------------------------------------------------------------------------
-- Catalog (read-only from the API's point of view; seeded out of band)
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS products (
  product_id  TEXT PRIMARY KEY,
  name        TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  price       REAL NOT NULL,
  quantity    TEXT NOT NULL DEFAULT '',
  category    TEXT NOT NULL DEFAULT '',
  image       TEXT NOT NULL DEFAULT '',
  -- NULL means "stock is not tracked for this product", which the cart treats
  -- as always available. 0 means genuinely out of stock.
  stock       INTEGER
);

CREATE TABLE IF NOT EXISTS banners (
  banner_id TEXT PRIMARY KEY,
  title     TEXT NOT NULL,
  image     TEXT NOT NULL,
  -- Mongo stored `isActive` and the query was `{$ne: false}`, i.e. a missing
  -- flag counted as active. DEFAULT 1 keeps that behaviour for new rows.
  is_active INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS offers (
  offer_id    TEXT PRIMARY KEY,
  title       TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT ''
);

-- ---------------------------------------------------------------------------
-- Users
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS users (
  -- The Firebase uid, which was Mongo's `_id` on this collection.
  uid           TEXT PRIMARY KEY,
  email         TEXT,
  display_name  TEXT,
  phone_number  TEXT,
  referral_code TEXT,
  photo_base64  TEXT,
  -- ISO 8601 UTC string. SQLite has no date type and lexical order on ISO 8601
  -- is chronological order, so this sorts and compares correctly as TEXT.
  created_at    TEXT NOT NULL
);

-- Deliberately not UNIQUE: Mongo had no unique index here either, and making it
-- unique would turn a referral-code collision into a failed signup.
CREATE INDEX IF NOT EXISTS idx_users_referral_code ON users (referral_code);

-- ---------------------------------------------------------------------------
-- Addresses
-- ---------------------------------------------------------------------------

-- `seq` exists purely to preserve the order of the JSON array these rows
-- replaced -- the app renders addresses in the order they were added. An
-- explicit AUTOINCREMENT column is used rather than the implicit rowid because
-- rowids are not guaranteed stable across a VACUUM.
CREATE TABLE IF NOT EXISTS addresses (
  seq               INTEGER PRIMARY KEY AUTOINCREMENT,
  address_id        TEXT NOT NULL UNIQUE,
  uid               TEXT NOT NULL,
  formatted_address TEXT NOT NULL DEFAULT '',
  apartment         TEXT NOT NULL DEFAULT '',
  tower_block       TEXT,
  house_number      TEXT NOT NULL DEFAULT '',
  floor             TEXT,
  street            TEXT NOT NULL DEFAULT '',
  city              TEXT,
  state             TEXT,
  landmark          TEXT,
  contact_number    TEXT NOT NULL DEFAULT '',
  contact_name      TEXT NOT NULL DEFAULT '',
  latitude          REAL,
  longitude         REAL
);

CREATE INDEX IF NOT EXISTS idx_addresses_uid ON addresses (uid, seq);

-- ---------------------------------------------------------------------------
-- Cart
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS cart_items (
  seq               INTEGER PRIMARY KEY AUTOINCREMENT,
  uid               TEXT NOT NULL,
  product_id        TEXT NOT NULL,
  quantity          INTEGER NOT NULL DEFAULT 0,
  frequency         TEXT NOT NULL DEFAULT 'Buy Once',
  delivery_date     TEXT,
  -- A caller-supplied map of arbitrary keys to numbers; JSON is its natural
  -- shape, and nothing server-side ever queries inside it.
  custom_quantities TEXT,
  interval_days     INTEGER,
  is_paused         INTEGER NOT NULL DEFAULT 0,
  -- One line per product per user, which is what made the ON CONFLICT upsert in
  -- addToCart possible.
  UNIQUE (uid, product_id)
);

-- ---------------------------------------------------------------------------
-- Wallet
-- ---------------------------------------------------------------------------

-- `balance` is a materialised aggregate, not an independent fact: it is always
-- rewritten as ROUND(SUM(amount) over successful transactions, 2) in the same
-- transaction that touches the ledger. That is what makes a debit atomic
-- without a trigger -- see src/services/wallet.ts.
CREATE TABLE IF NOT EXISTS wallets (
  uid     TEXT PRIMARY KEY,
  balance REAL NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS wallet_transactions (
  seq                 INTEGER PRIMARY KEY AUTOINCREMENT,
  transaction_id      TEXT NOT NULL UNIQUE,
  uid                 TEXT NOT NULL,
  -- Signed: positive credits (recharge, refund), negative debits (a purchase).
  amount              REAL NOT NULL,
  -- 'created' while a Razorpay payment is pending, 'success' once confirmed.
  -- Only 'success' rows count towards the balance.
  status              TEXT NOT NULL,
  razorpay_order_id   TEXT,
  razorpay_payment_id TEXT,
  reference           TEXT,
  created_at          TEXT NOT NULL,
  FOREIGN KEY (uid) REFERENCES wallets (uid) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_wallet_transactions_uid ON wallet_transactions (uid, seq);

-- ---------------------------------------------------------------------------
-- Orders
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS orders (
  order_id       TEXT PRIMARY KEY,
  uid            TEXT NOT NULL,
  -- The delivery address as it stood when the order was placed, stored whole.
  -- An order is an immutable historical record: it must not change when the
  -- user later edits or deletes that address, and no query ever reads
  -- individual fields out of it.
  address_json   TEXT NOT NULL,
  subtotal       REAL NOT NULL,
  total          REAL NOT NULL,
  payment_method TEXT NOT NULL DEFAULT 'wallet',
  status         TEXT NOT NULL DEFAULT 'placed',
  created_at     TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_orders_uid_created ON orders (uid, created_at DESC);

CREATE TABLE IF NOT EXISTS order_items (
  seq           INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id      TEXT NOT NULL,
  product_id    TEXT NOT NULL,
  -- Name and price are copied, not joined: the order must keep showing what the
  -- customer actually paid even after the catalog is repriced.
  name          TEXT NOT NULL,
  price         REAL NOT NULL,
  quantity      INTEGER NOT NULL,
  frequency     TEXT NOT NULL DEFAULT 'Buy Once',
  delivery_date TEXT,
  -- A cart holds one line per product, so an order can never contain the same
  -- product twice. Declaring that makes re-running the data import harmless
  -- (INSERT OR IGNORE) instead of duplicating every line item.
  UNIQUE (order_id, product_id),
  FOREIGN KEY (order_id) REFERENCES orders (order_id) ON DELETE CASCADE
);

-- ---------------------------------------------------------------------------
-- Support tickets
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS tickets (
  seq        INTEGER PRIMARY KEY AUTOINCREMENT,
  ticket_id  TEXT NOT NULL UNIQUE,
  uid        TEXT NOT NULL,
  subject    TEXT NOT NULL DEFAULT '',
  message    TEXT NOT NULL DEFAULT '',
  status     TEXT NOT NULL DEFAULT 'open',
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_tickets_uid ON tickets (uid, seq);
