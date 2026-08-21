from pydantic import BaseModel, ConfigDict, Field

from app.models.address import Address


class OrderItem(BaseModel):
    productId: str
    name: str
    price: float
    quantity: int
    frequency: str = "Buy Once"
    deliveryDate: str | None = None


class OrderDocument(BaseModel):
    orderId: str = Field(alias="_id")
    uid: str
    items: list[OrderItem]
    address: Address
    subtotal: float
    total: float
    paymentMethod: str = "wallet"
    status: str = "placed"
    createdAt: str

    model_config = ConfigDict(populate_by_name=True)
