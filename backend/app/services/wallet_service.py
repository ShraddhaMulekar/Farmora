import hashlib
import hmac
import uuid

import httpx
from motor.motor_asyncio import AsyncIOMotorDatabase

from app.core.config import settings

COLLECTION_NAME = "wallets"
RAZORPAY_ORDERS_URL = "https://api.razorpay.com/v1/orders"


class PaymentsNotConfiguredError(Exception):
    pass


class InvalidAmountError(Exception):
    pass


class TransactionNotFoundError(Exception):
    pass


class SignatureVerificationError(Exception):
    pass


class InsufficientBalanceError(Exception):
    def __init__(self, required: float, available: float):
        self.required = required
        self.available = available
        super().__init__(
            f"Insufficient wallet balance: need {required:.2f}, have {available:.2f}"
        )


def _is_configured() -> bool:
    return bool(settings.razorpay_key_id) and bool(settings.razorpay_key_secret)


async def get_balance(db: AsyncIOMotorDatabase, *, uid: str) -> float:
    document = await db[COLLECTION_NAME].find_one({"_id": uid})
    return document["balance"] if document else 0.0


async def debit_wallet(
    db: AsyncIOMotorDatabase,
    *,
    uid: str,
    amount: float,
    reference: str,
) -> float:
    """Deducts `amount` from the user's wallet balance for a completed purchase
    (e.g. placing an order). Raises InsufficientBalanceError if the balance is
    too low -- callers should treat this as a hard stop, not something to retry.
    """
    if amount <= 0:
        raise InvalidAmountError()

    document = await db[COLLECTION_NAME].find_one({"_id": uid})
    balance = document["balance"] if document else 0.0

    # Guard against float drift (e.g. 999.9999999999999 vs 1000) with a tiny epsilon.
    if balance + 1e-6 < amount:
        raise InsufficientBalanceError(required=amount, available=balance)

    new_balance = round(balance - amount, 2)
    transaction = {
        "transactionId": uuid.uuid4().hex,
        "amount": -round(amount, 2),
        "status": "success",
        "razorpayOrderId": None,
        "razorpayPaymentId": None,
        "reference": reference,
    }
    transactions = document["transactions"] if document else []
    transactions.append(transaction)

    await db[COLLECTION_NAME].update_one(
        {"_id": uid},
        {"$set": {"balance": new_balance, "transactions": transactions}},
        upsert=True,
    )

    return new_balance


async def credit_wallet(
    db: AsyncIOMotorDatabase,
    *,
    uid: str,
    amount: float,
    reference: str,
) -> float:
    """Adds `amount` back to the wallet balance without going through Razorpay --
    used to roll back a debit if placing an order fails right after payment."""
    if amount <= 0:
        raise InvalidAmountError()

    document = await db[COLLECTION_NAME].find_one({"_id": uid})
    balance = document["balance"] if document else 0.0
    new_balance = round(balance + amount, 2)
    transaction = {
        "transactionId": uuid.uuid4().hex,
        "amount": round(amount, 2),
        "status": "success",
        "razorpayOrderId": None,
        "razorpayPaymentId": None,
        "reference": reference,
    }
    transactions = document["transactions"] if document else []
    transactions.append(transaction)

    await db[COLLECTION_NAME].update_one(
        {"_id": uid},
        {"$set": {"balance": new_balance, "transactions": transactions}},
        upsert=True,
    )

    return new_balance


async def create_recharge_order(
    db: AsyncIOMotorDatabase,
    *,
    uid: str,
    amount: float,
) -> dict:
    if amount <= 0:
        raise InvalidAmountError()

    if not _is_configured():
        raise PaymentsNotConfiguredError()

    amount_in_paise = int(round(amount * 100))
    transaction_id = uuid.uuid4().hex

    async with httpx.AsyncClient(timeout=15.0) as client:
        response = await client.post(
            RAZORPAY_ORDERS_URL,
            auth=(settings.razorpay_key_id, settings.razorpay_key_secret),
            json={
                "amount": amount_in_paise,
                "currency": "INR",
                "receipt": transaction_id,
            },
        )
        response.raise_for_status()
        order = response.json()

    transaction = {
        "transactionId": transaction_id,
        "amount": amount,
        "status": "created",
        "razorpayOrderId": order["id"],
        "razorpayPaymentId": None,
    }

    await db[COLLECTION_NAME].update_one(
        {"_id": uid},
        {
            "$push": {"transactions": transaction},
            "$setOnInsert": {"balance": 0.0},
        },
        upsert=True,
    )

    return {
        "transactionId": transaction_id,
        "razorpayOrderId": order["id"],
        "amount": amount,
    }


async def confirm_recharge(
    db: AsyncIOMotorDatabase,
    *,
    uid: str,
    transaction_id: str,
    razorpay_order_id: str,
    razorpay_payment_id: str,
    razorpay_signature: str,
) -> float:
    if not _is_configured():
        raise PaymentsNotConfiguredError()

    expected_signature = hmac.new(
        settings.razorpay_key_secret.encode(),
        f"{razorpay_order_id}|{razorpay_payment_id}".encode(),
        hashlib.sha256,
    ).hexdigest()

    if not hmac.compare_digest(expected_signature, razorpay_signature):
        raise SignatureVerificationError()

    document = await db[COLLECTION_NAME].find_one({"_id": uid})
    if document is None:
        raise TransactionNotFoundError()

    transactions = document["transactions"]
    transaction = next(
        (item for item in transactions if item["transactionId"] == transaction_id),
        None,
    )
    if transaction is None:
        raise TransactionNotFoundError()

    if transaction["status"] == "success":
        return document["balance"]

    transaction["status"] = "success"
    transaction["razorpayPaymentId"] = razorpay_payment_id
    new_balance = document["balance"] + transaction["amount"]

    await db[COLLECTION_NAME].update_one(
        {"_id": uid},
        {"$set": {"transactions": transactions, "balance": new_balance}},
    )

    return new_balance
