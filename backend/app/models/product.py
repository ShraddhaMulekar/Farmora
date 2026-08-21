from pydantic import BaseModel


class ProductDocument(BaseModel):
    productId: str
    name: str
    description: str
    price: float
    quantity: str
    category: str
    image: str
    stock: int | None = None
