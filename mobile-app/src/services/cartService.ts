import { API_BASE_URL } from '../config/api';

export type CartItem = {
  productId: string;
  quantity: number;
  frequency: string;
  deliveryDate: string | null;
  customQuantities?: Record<string, number> | null;
  intervalDays?: number | null;
  isPaused?: boolean;
};

export type Cart = {
  items: CartItem[];
};

export type AddToCartOptions = {
  customQuantities?: Record<string, number>;
  intervalDays?: number;
};

export async function addToCart(
  idToken: string,
  productId: string,
  quantity = 1,
  frequency = 'Buy Once',
  deliveryDate?: string,
  options?: AddToCartOptions,
): Promise<Cart> {
  const response = await fetch(`${API_BASE_URL}/cart`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({
      productId,
      quantity,
      frequency,
      deliveryDate: deliveryDate ?? null,
      customQuantities: options?.customQuantities ?? null,
      intervalDays: options?.intervalDays ?? null,
    }),
  });

  if (response.status === 404) {
    throw new Error('Product not found.');
  }

  if (response.status === 409) {
    throw new Error('This product is out of stock.');
  }

  if (!response.ok) {
    throw new Error(`Could not update cart (status ${response.status}).`);
  }

  return response.json();
}

export async function getCart(idToken: string): Promise<Cart> {
  const response = await fetch(`${API_BASE_URL}/cart`, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${idToken}`,
    },
  });

  if (!response.ok) {
    throw new Error(`Could not load your cart (status ${response.status}).`);
  }

  return response.json();
}

export type UpdateCartItemPayload = {
  quantity?: number;
  frequency?: string;
  deliveryDate?: string;
  customQuantities?: Record<string, number>;
  intervalDays?: number;
  isPaused?: boolean;
};

export async function updateCartItem(
  idToken: string,
  productId: string,
  payload: UpdateCartItemPayload,
): Promise<Cart> {
  const response = await fetch(`${API_BASE_URL}/cart/${productId}`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    throw new Error(`Could not update this item (status ${response.status}).`);
  }

  return response.json();
}

export async function updateCartItemQuantity(
  idToken: string,
  productId: string,
  quantity: number,
): Promise<Cart> {
  return updateCartItem(idToken, productId, { quantity });
}

export async function setCartItemPaused(
  idToken: string,
  productId: string,
  isPaused: boolean,
): Promise<Cart> {
  return updateCartItem(idToken, productId, { isPaused });
}

export async function removeCartItem(idToken: string, productId: string): Promise<Cart> {
  const response = await fetch(`${API_BASE_URL}/cart/${productId}`, {
    method: 'DELETE',
    headers: {
      Authorization: `Bearer ${idToken}`,
    },
  });

  if (!response.ok) {
    throw new Error(`Could not remove this item (status ${response.status}).`);
  }

  return response.json();
}

export async function clearCart(idToken: string): Promise<Cart> {
  const response = await fetch(`${API_BASE_URL}/cart`, {
    method: 'DELETE',
    headers: {
      Authorization: `Bearer ${idToken}`,
    },
  });

  if (!response.ok) {
    throw new Error(`Could not clear your cart (status ${response.status}).`);
  }

  return response.json();
}
