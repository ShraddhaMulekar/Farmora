from pydantic import BaseModel


class BannerDocument(BaseModel):
    bannerId: str
    title: str
    image: str
    isActive: bool | None = None
