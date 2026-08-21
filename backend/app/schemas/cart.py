from pydantic import BaseModel


class AddToCartRequest(BaseModel):
    productId: str
    quantity: int = 1
    frequency: str = "Buy Once"
    deliveryDate: str | None = None
    customQuantities: dict[str, int] | None = None
    intervalDays: int | None = None


class UpdateCartItemRequest(BaseModel):
    quantity: int | None = None
    frequency: str | None = None
    deliveryDate: str | None = None
    customQuantities: dict[str, int] | None = None
    intervalDays: int | None = None
    isPaused: bool | None = None


class CartItemResponse(BaseModel):
    productId: str
    quantity: int
    frequency: str = "Buy Once"
    deliveryDate: str | None = None
    customQuantities: dict[str, int] | None = None
    intervalDays: int | None = None
    isPaused: bool = False


class CartResponse(BaseModel):
    items: list[CartItemResponse]
