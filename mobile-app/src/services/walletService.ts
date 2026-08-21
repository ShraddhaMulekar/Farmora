import { API_BASE_URL } from '../config/api';

export class PaymentsNotConfiguredError extends Error {}

export async function getWalletBalance(idToken: string): Promise<number> {
  const response = await fetch(`${API_BASE_URL}/wallet/balance`, {
    headers: { Authorization: `Bearer ${idToken}` },
  });

  if (!response.ok) {
    throw new Error(`Could not load your wallet balance (status ${response.status}).`);
  }

  const data = await response.json();
  return data.balance;
}

export type RechargeOrder = {
  transactionId: string;
  razorpayOrderId: string;
  razorpayKeyId: string;
  amount: number;
  currency: string;
};

export async function createRechargeOrder(idToken: string, amount: number): Promise<RechargeOrder> {
  const response = await fetch(`${API_BASE_URL}/wallet/recharge/order`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({ amount }),
  });

  if (response.status === 501) {
    throw new PaymentsNotConfiguredError(
      'Wallet payments are not set up yet. Add Razorpay keys to the backend to enable this.',
    );
  }

  if (!response.ok) {
    throw new Error(`Could not start the payment (status ${response.status}).`);
  }

  return response.json();
}

export type ConfirmRechargePayload = {
  transactionId: string;
  razorpayOrderId: string;
  razorpayPaymentId: string;
  razorpaySignature: string;
};

export async function confirmRecharge(
  idToken: string,
  payload: ConfirmRechargePayload,
): Promise<number> {
  const response = await fetch(`${API_BASE_URL}/wallet/recharge/confirm`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    throw new Error(`Could not confirm the payment (status ${response.status}).`);
  }

  const data = await response.json();
  return data.balance;
}
