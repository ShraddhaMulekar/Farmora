from motor.motor_asyncio import AsyncIOMotorDatabase

from app.models.product import ProductDocument

COLLECTION_NAME = "products"


async def list_products(db: AsyncIOMotorDatabase) -> list[ProductDocument]:
    documents = await db[COLLECTION_NAME].find().to_list(length=None)
    return [ProductDocument(**document) for document in documents]


async def get_product_by_id(db: AsyncIOMotorDatabase, product_id: str) -> ProductDocument | None:
    document = await db[COLLECTION_NAME].find_one({"productId": product_id})
    if document is None:
        return None
    return ProductDocument(**document)
