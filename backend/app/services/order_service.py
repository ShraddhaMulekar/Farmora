import uuid
from datetime import datetime, timezone

from motor.motor_asyncio import AsyncIOMotorDatabase

from app.services import address_service, cart_service, product_service, wallet_service

COLLECTION_NAME = "orders"


class EmptyCartError(Exception):
    pass


class AddressNotFoundError(Exception):
    pass


class OrderNotFoundError(Exception):
    pass


async def _build_order_items(db: AsyncIOMotorDatabase, cart_items: list) -> tuple[list[dict], float]:
    order_items: list[dict] = []
    subtotal = 0.0
    for item in cart_items:
        product = await product_service.get_product_by_id(db, item.productId)
        if product is None:
            # The product was removed/renamed after being added to the cart --
            # skip it rather than failing the whole order, but never silently
            # charge for something we can no longer price.
            continue
        line_total = round(product.price * item.quantity, 2)
        subtotal = round(subtotal + line_total, 2)
        order_items.append(
            {
                "productId": item.productId,
                "name": product.name,
                "price": product.price,
                "quantity": item.quantity,
                "frequency": item.frequency,
                "deliveryDate": item.deliveryDate,
            }
        )
    return order_items, subtotal


async def place_order(db: AsyncIOMotorDatabase, *, uid: str, address_id: str) -> dict:
    cart = await cart_service.get_cart(db, uid=uid)
    if not cart.items:
        raise EmptyCartError()

    addresses = await address_service.list_addresses(db, uid=uid)
    address = next((item for item in addresses if item["addressId"] == address_id), None)
    if address is None:
        raise AddressNotFoundError()

    order_items, subtotal = await _build_order_items(db, cart.items)
    if not order_items:
        # Every item in the cart referenced a product that no longer exists.
        raise EmptyCartError()

    total = subtotal

    # Debit first -- if this fails (insufficient balance), nothing else is touched.
    new_balance = await wallet_service.debit_wallet(
        db, uid=uid, amount=total, reference="order_payment"
    )

    order_id = uuid.uuid4().hex
    created_at = datetime.now(timezone.utc).isoformat()
    order_doc = {
        "_id": order_id,
        "uid": uid,
        "items": order_items,
        "address": address,
        "subtotal": subtotal,
        "total": total,
        "paymentMethod": "wallet",
        "status": "placed",
        "createdAt": created_at,
    }

    try:
        await db[COLLECTION_NAME].insert_one(order_doc)
    except Exception:
        # Refund immediately if we couldn't persist the order -- the user's
        # money must never be stuck in limbo between "debited" and "recorded".
        await wallet_service.credit_wallet(
            db, uid=uid, amount=total, reference="order_payment_rollback"
        )
        raise

    await cart_service.clear_cart(db, uid=uid)

    return {
        "orderId": order_id,
        "items": order_items,
        "address": address,
        "subtotal": subtotal,
        "total": total,
        "paymentMethod": "wallet",
        "status": "placed",
        "createdAt": created_at,
        "walletBalance": new_balance,
    }


async def list_orders(db: AsyncIOMotorDatabase, *, uid: str) -> list[dict]:
    cursor = db[COLLECTION_NAME].find({"uid": uid}).sort("createdAt", -1)
    documents = await cursor.to_list(length=None)
    results = []
    for doc in documents:
        results.append(
            {
                "orderId": doc["_id"],
                "items": doc["items"],
                "address": doc["address"],
                "subtotal": doc["subtotal"],
                "total": doc["total"],
                "paymentMethod": doc.get("paymentMethod", "wallet"),
                "status": doc["status"],
                "createdAt": doc["createdAt"],
            }
        )
    return results
