from motor.motor_asyncio import AsyncIOMotorDatabase

from app.services import banner_service, offer_service, product_service

FEATURED_PRODUCT_LIMIT = 5


async def get_home_data(db: AsyncIOMotorDatabase) -> dict:
    products = await product_service.list_products(db)
    banners = await banner_service.list_active_banners(db)
    offers = await offer_service.list_offers(db)

    featured_products = products[:FEATURED_PRODUCT_LIMIT]
    categories = sorted({product.category for product in products})

    return {
        "featuredProducts": featured_products,
        "categories": categories,
        "offers": offers,
        "banners": banners,
    }
