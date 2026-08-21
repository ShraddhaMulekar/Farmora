from motor.motor_asyncio import AsyncIOMotorDatabase

from app.models.cart import CartDocument
from app.services import product_service

COLLECTION_NAME = "carts"


class ProductNotFoundError(Exception):
    pass


class OutOfStockError(Exception):
    pass


class ItemNotFoundError(Exception):
    pass


async def add_to_cart(
    db: AsyncIOMotorDatabase,
    *,
    uid: str,
    product_id: str,
    quantity: int,
    frequency: str = "Buy Once",
    delivery_date: str | None = None,
    custom_quantities: dict[str, int] | None = None,
    interval_days: int | None = None,
) -> CartDocument:
    product = await product_service.get_product_by_id(db, product_id)
    if product is None:
        raise ProductNotFoundError()

    if product.stock is not None and product.stock <= 0:
        raise OutOfStockError()

    document = await db[COLLECTION_NAME].find_one({"_id": uid})

    if document is None:
        items = [
            {
                "productId": product_id,
                "quantity": quantity,
                "frequency": frequency,
                "deliveryDate": delivery_date,
                "customQuantities": custom_quantities,
                "intervalDays": interval_days,
                "isPaused": False,
            }
        ]
    else:
        items = document["items"]
        existing_item = next(
            (item for item in items if item["productId"] == product_id),
            None,
        )
        if existing_item is not None:
            existing_item["quantity"] += quantity
            existing_item["frequency"] = frequency
            existing_item["deliveryDate"] = delivery_date
            existing_item["customQuantities"] = custom_quantities
            existing_item["intervalDays"] = interval_days
        else:
            items.append(
                {
                    "productId": product_id,
                    "quantity": quantity,
                    "frequency": frequency,
                    "deliveryDate": delivery_date,
                    "customQuantities": custom_quantities,
                    "intervalDays": interval_days,
                    "isPaused": False,
                }
            )

    await db[COLLECTION_NAME].update_one(
        {"_id": uid},
        {"$set": {"items": items}},
        upsert=True,
    )

    return CartDocument(_id=uid, items=items)


async def get_cart(db: AsyncIOMotorDatabase, *, uid: str) -> CartDocument:
    document = await db[COLLECTION_NAME].find_one({"_id": uid})
    items = document["items"] if document else []
    return CartDocument(_id=uid, items=items)


async def update_item(
    db: AsyncIOMotorDatabase,
    *,
    uid: str,
    product_id: str,
    quantity: int | None = None,
    frequency: str | None = None,
    delivery_date: str | None = None,
    custom_quantities: dict[str, int] | None = None,
    interval_days: int | None = None,
    is_paused: bool | None = None,
) -> CartDocument:
    if quantity is not None and quantity < 1:
        return await remove_item(db, uid=uid, product_id=product_id)

    document = await db[COLLECTION_NAME].find_one({"_id": uid})
    if document is None:
        raise ItemNotFoundError()

    items = document["items"]
    existing_item = next(
        (item for item in items if item["productId"] == product_id),
        None,
    )
    if existing_item is None:
        raise ItemNotFoundError()

    if quantity is not None:
        existing_item["quantity"] = quantity
    if frequency is not None:
        existing_item["frequency"] = frequency
    if delivery_date is not None:
        existing_item["deliveryDate"] = delivery_date
    if custom_quantities is not None:
        existing_item["customQuantities"] = custom_quantities
    if interval_days is not None:
        existing_item["intervalDays"] = interval_days
    if is_paused is not None:
        existing_item["isPaused"] = is_paused

    await db[COLLECTION_NAME].update_one(
        {"_id": uid},
        {"$set": {"items": items}},
    )

    return CartDocument(_id=uid, items=items)


async def remove_item(
    db: AsyncIOMotorDatabase,
    *,
    uid: str,
    product_id: str,
) -> CartDocument:
    document = await db[COLLECTION_NAME].find_one({"_id": uid})
    if document is None:
        raise ItemNotFoundError()

    items = [item for item in document["items"] if item["productId"] != product_id]
    if len(items) == len(document["items"]):
        raise ItemNotFoundError()

    await db[COLLECTION_NAME].update_one(
        {"_id": uid},
        {"$set": {"items": items}},
    )

    return CartDocument(_id=uid, items=items)


async def clear_cart(db: AsyncIOMotorDatabase, *, uid: str) -> CartDocument:
    await db[COLLECTION_NAME].update_one(
        {"_id": uid},
        {"$set": {"items": []}},
        upsert=True,
    )
    return CartDocument(_id=uid, items=[])
