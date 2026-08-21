from motor.motor_asyncio import AsyncIOMotorDatabase

from app.models.banner import BannerDocument

COLLECTION_NAME = "banners"


async def list_active_banners(db: AsyncIOMotorDatabase) -> list[BannerDocument]:
    documents = await db[COLLECTION_NAME].find({"isActive": {"$ne": False}}).to_list(length=None)
    return [BannerDocument(**document) for document in documents]
