import { Hono } from 'hono';

import { getHomeData, getProductById, listProducts } from '../services/catalog';
import { as503, httpError } from '../lib/http';
import type { AppBindings } from '../types';

/** products.py and home.py -- both public, no auth required. */

export const catalogRoutes = new Hono<AppBindings>();

catalogRoutes.get('/products', async (c) => {
  const products = await as503('Could not reach the database', () => listProducts(c.get('db')));
  return c.json(products);
});

catalogRoutes.get('/products/:productId', async (c) => {
  const productId = c.req.param('productId');
  const product = await as503('Could not reach the database', () =>
    getProductById(c.get('db'), productId),
  );

  if (product === null) {
    throw httpError(404, `No product found with id '${productId}'.`);
  }
  return c.json(product);
});

catalogRoutes.get('/home', async (c) => {
  const home = await as503('Could not reach the database', () => getHomeData(c.get('db')));
  return c.json(home);
});
