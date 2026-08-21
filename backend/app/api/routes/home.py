from fastapi import APIRouter, Depends, HTTPException, status
from motor.motor_asyncio import AsyncIOMotorDatabase

from app.db.mongodb import get_database
from app.schemas.banner import BannerResponse
from app.schemas.home import HomeResponse
from app.schemas.offer import OfferResponse
from app.schemas.product import ProductResponse
from app.services import home_service

router = APIRouter(tags=["home"])


@router.get("/home", response_model=HomeResponse)
async def get_home_route(
    db: AsyncIOMotorDatabase = Depends(get_database),
) -> HomeResponse:
    try:
        home_data = await home_service.get_home_data(db)
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=f"Could not reach the database: {exc}",
        ) from exc

    return HomeResponse(
        featuredProducts=[
            ProductResponse(**product.model_dump()) for product in home_data["featuredProducts"]
        ],
        categories=home_data["categories"],
        offers=[OfferResponse(**offer.model_dump()) for offer in home_data["offers"]],
        banners=[BannerResponse(**banner.model_dump()) for banner in home_data["banners"]],
    )
