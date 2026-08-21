/**
 * Stand-ins for the per-service exception classes in the Python app. Routes
 * catch these to choose a status code, exactly as the FastAPI handlers did.
 */

export class AddressNotFoundError extends Error {}
export class ProductNotFoundError extends Error {}
export class OutOfStockError extends Error {}
export class ItemNotFoundError extends Error {}
export class UserNotFoundError extends Error {}
export class EmptyCartError extends Error {}
export class OrderNotFoundError extends Error {}
export class PaymentsNotConfiguredError extends Error {}
export class InvalidAmountError extends Error {}
export class TransactionNotFoundError extends Error {}
export class SignatureVerificationError extends Error {}

export class InsufficientBalanceError extends Error {
  constructor(
    readonly required: number,
    readonly available: number,
  ) {
    super(`Insufficient wallet balance: need ${required.toFixed(2)}, have ${available.toFixed(2)}`);
  }
}
