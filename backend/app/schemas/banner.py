from pydantic import BaseModel


class BannerResponse(BaseModel):
    bannerId: str
    title: str
    image: str
