import { API_BASE_URL } from '../config/api';

export type OrderItem = {
  productId: string;
  name: string;
  price: number;
  quantity: number;
  frequency: string;
  deliveryDate: string | null;
};

export type OrderAddress = {
  addressId: string;
  formattedAddress: string;
  apartment: string;
  towerBlock?: string;
  houseNumber: string;
  floor?: string;
  street: string;
  landmark?: string;
  contactNumber: string;
  contactName: string;
  latitude?: number;
  longitude?: number;
};

export type Order = {
  orderId: string;
  items: OrderItem[];
  address: OrderAddress;
  subtotal: number;
  total: number;
  paymentMethod: string;
  status: string;
  createdAt: string;
};

export class EmptyCartError extends Error {}
export class OrderAddressNotFoundError extends Error {}
export class InsufficientBalanceError extends Error {
  required: number;
  available: number;

  constructor(message: string, required: number, available: number) {
    super(message);
    this.required = required;
    this.available = available;
  }
}

function extractAmounts(message: string): { required?: number; available?: number } {
  // The backend embeds both amounts in its message, e.g.
  // "Your wallet balance (₹120.00) is less than the order total (₹360.00)."
  const matches = [...message.matchAll(/₹([\d.]+)/g)].map(m => parseFloat(m[1]));
  return { available: matches[0], required: matches[1] };
}

export async function placeOrder(idToken: string, addressId: string): Promise<{ order: Order; walletBalance: number }> {
  const response = await fetch(`${API_BASE_URL}/orders/place`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({ addressId }),
  });

  if (response.status === 400) {
    const data = await response.json().catch(() => undefined);
    throw new EmptyCartError(data?.detail ?? 'Your cart is empty.');
  }

  if (response.status === 404) {
    const data = await response.json().catch(() => undefined);
    throw new OrderAddressNotFoundError(data?.detail ?? 'That delivery address could not be found.');
  }

  if (response.status === 402) {
    const data = await response.json().catch(() => undefined);
    const message = data?.detail ?? 'Your wallet balance is not enough to place this order.';
    const { required, available } = extractAmounts(message);
    throw new InsufficientBalanceError(message, required ?? 0, available ?? 0);
  }

  if (!response.ok) {
    throw new Error(`Could not place your order (status ${response.status}).`);
  }

  return response.json();
}

export async function getOrders(idToken: string): Promise<Order[]> {
  const response = await fetch(`${API_BASE_URL}/orders`, {
    headers: { Authorization: `Bearer ${idToken}` },
  });

  if (!response.ok) {
    throw new Error(`Could not load your orders (status ${response.status}).`);
  }

  const data = await response.json();
  return data.orders;
}
