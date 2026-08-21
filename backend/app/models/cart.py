from pydantic import BaseModel, ConfigDict, Field


class CartItem(BaseModel):
    productId: str
    quantity: int
    frequency: str = "Buy Once"
    deliveryDate: str | None = None
    customQuantities: dict[str, int] | None = None
    intervalDays: int | None = None
    isPaused: bool = False


class CartDocument(BaseModel):
    uid: str = Field(alias="_id")
    items: list[CartItem]

    model_config = ConfigDict(populate_by_name=True)
