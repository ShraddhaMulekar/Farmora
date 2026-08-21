from pydantic import BaseModel


class OfferResponse(BaseModel):
    offerId: str
    title: str
    description: str
