from pydantic import BaseModel

from app.schemas.address import AddressResponse


class PlaceOrderRequest(BaseModel):
    addressId: str


class OrderItemResponse(BaseModel):
    productId: str
    name: str
    price: float
    quantity: int
    frequency: str = "Buy Once"
    deliveryDate: str | None = None


class OrderResponse(BaseModel):
    orderId: str
    items: list[OrderItemResponse]
    address: AddressResponse
    subtotal: float
    total: float
    paymentMethod: str = "wallet"
    status: str
    createdAt: str


class PlaceOrderResponse(BaseModel):
    order: OrderResponse
    walletBalance: float


class OrdersListResponse(BaseModel):
    orders: list[OrderResponse]
