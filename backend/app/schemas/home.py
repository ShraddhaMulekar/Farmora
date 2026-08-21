from pydantic import BaseModel

from app.schemas.banner import BannerResponse
from app.schemas.offer import OfferResponse
from app.schemas.product import ProductResponse


class HomeResponse(BaseModel):
    featuredProducts: list[ProductResponse]
    categories: list[str]
    offers: list[OfferResponse]
    banners: list[BannerResponse]
