from pydantic import BaseModel


class OfferDocument(BaseModel):
    offerId: str
    title: str
    description: str
