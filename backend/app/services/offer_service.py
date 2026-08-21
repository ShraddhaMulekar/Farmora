from motor.motor_asyncio import AsyncIOMotorDatabase

from app.models.offer import OfferDocument

COLLECTION_NAME = "offers"


async def list_offers(db: AsyncIOMotorDatabase) -> list[OfferDocument]:
    documents = await db[COLLECTION_NAME].find().to_list(length=None)
    return [OfferDocument(**document) for document in documents]
