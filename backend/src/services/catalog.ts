import { num, numOrNull, rows, selectAll, selectOne, stmt, text, type Row } from '../lib/d1';

/**
 * Products, banners and offers -- the read-only catalog. Ported from
 * product_service.py, banner_service.py, offer_service.py and home_service.py.
 *
 * Columns are read explicitly rather than spread into the response, so the
 * response shape is decided here and a column added to the schema later can
 * never start leaking into the API by accident.
 */

export interface Product {
  productId: string;
  name: string;
  description: string;
  price: number;
  quantity: string;
  category: string;
  image: string;
  stock: number | null;
}

export interface Banner {
  bannerId: string;
  title: string;
  image: string;
}

export interface Offer {
  offerId: string;
  title: string;
  description: string;
}

const FEATURED_PRODUCT_LIMIT = 5;

const PRODUCT_COLUMNS =
  'product_id, name, description, price, quantity, category, image, stock';

// Insertion order, matching the unsorted Mongo `find()` this replaces -- the
// catalog is curated, and `featuredProducts` is "the first five" by that
// curation rather than by name or price.
const LIST_PRODUCTS_SQL = `SELECT ${PRODUCT_COLUMNS} FROM products ORDER BY rowid`;
const LIST_BANNERS_SQL =
  'SELECT banner_id, title, image FROM banners WHERE is_active != 0 ORDER BY rowid';
const LIST_OFFERS_SQL = 'SELECT offer_id, title, description FROM offers ORDER BY rowid';

function toProduct(row: Row): Product {
  return {
    productId: text(row.product_id),
    name: text(row.name),
    description: text(row.description),
    price: num(row.price),
    quantity: text(row.quantity),
    category: text(row.category),
    image: text(row.image),
    stock: numOrNull(row.stock),
  };
}

function toBanner(row: Row): Banner {
  return {
    bannerId: text(row.banner_id),
    title: text(row.title),
    image: text(row.image),
  };
}

function toOffer(row: Row): Offer {
  return {
    offerId: text(row.offer_id),
    title: text(row.title),
    description: text(row.description),
  };
}

export async function listProducts(db: D1Database): Promise<Product[]> {
  return (await selectAll(db, LIST_PRODUCTS_SQL)).map(toProduct);
}

export async function getProductById(
  db: D1Database,
  productId: string,
): Promise<Product | null> {
  const row = await selectOne(
    db,
    `SELECT ${PRODUCT_COLUMNS} FROM products WHERE product_id = ?`,
    productId,
  );
  return row ? toProduct(row) : null;
}

/** Prices a whole cart in one query instead of one round-trip per line item. */
export async function getProductsByIds(
  db: D1Database,
  productIds: string[],
): Promise<Map<string, Product>> {
  if (productIds.length === 0) return new Map();

  const placeholders = productIds.map(() => '?').join(', ');
  const found = await selectAll(
    db,
    `SELECT ${PRODUCT_COLUMNS} FROM products WHERE product_id IN (${placeholders})`,
    ...productIds,
  );

  return new Map(found.map((row) => [text(row.product_id), toProduct(row)]));
}

export async function listActiveBanners(db: D1Database): Promise<Banner[]> {
  return (await selectAll(db, LIST_BANNERS_SQL)).map(toBanner);
}

export async function listOffers(db: D1Database): Promise<Offer[]> {
  return (await selectAll(db, LIST_OFFERS_SQL)).map(toOffer);
}

export async function getHomeData(db: D1Database) {
  // One batch, so the home screen costs a single call into D1 rather than three
  // sequential ones.
  const [productResult, bannerResult, offerResult] = await db.batch<Row>([
    stmt(db, LIST_PRODUCTS_SQL),
    stmt(db, LIST_BANNERS_SQL),
    stmt(db, LIST_OFFERS_SQL),
  ]);

  const products = rows(productResult).map(toProduct);

  return {
    featuredProducts: products.slice(0, FEATURED_PRODUCT_LIMIT),
    categories: [...new Set(products.map((product) => product.category))].sort(),
    offers: rows(offerResult).map(toOffer),
    banners: rows(bannerResult).map(toBanner),
  };
}
