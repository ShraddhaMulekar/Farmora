import { API_BASE_URL } from '../config/api';
import { Product } from '../types/product';
import { withTimeout } from '../utils/withTimeout';

const PRODUCTS_TIMEOUT_MS = 15000;

export async function getAllProducts(): Promise<Product[]> {
  const response = await withTimeout(
    fetch(`${API_BASE_URL}/products`),
    PRODUCTS_TIMEOUT_MS,
    'Loading products is taking too long. Check your internet connection and try again.',
  );

  if (!response.ok) {
    throw new Error(`Could not fetch products (status ${response.status}).`);
  }

  return response.json();
}

export async function getProductById(productId: string): Promise<Product> {
  const response = await withTimeout(
    fetch(`${API_BASE_URL}/products/${productId}`),
    PRODUCTS_TIMEOUT_MS,
    'Loading this product is taking too long. Check your internet connection and try again.',
  );

  if (response.status === 404) {
    throw new Error('Product not found.');
  }

  if (!response.ok) {
    throw new Error(`Could not fetch product (status ${response.status}).`);
  }

  return response.json();
}
