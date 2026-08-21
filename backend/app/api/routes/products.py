from fastapi import APIRouter, Depends, HTTPException, status
from motor.motor_asyncio import AsyncIOMotorDatabase

from app.db.mongodb import get_database
from app.schemas.product import ProductResponse
from app.services import product_service

router = APIRouter(tags=["products"])


@router.get("/products", response_model=list[ProductResponse])
async def list_products_route(
    db: AsyncIOMotorDatabase = Depends(get_database),
) -> list[ProductResponse]:
    try:
        products = await product_service.list_products(db)
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=f"Could not reach the database: {exc}",
        ) from exc

    return [ProductResponse(**product.model_dump()) for product in products]


@router.get("/products/{productId}", response_model=ProductResponse)
async def get_product_route(
    productId: str,
    db: AsyncIOMotorDatabase = Depends(get_database),
) -> ProductResponse:
    try:
        product = await product_service.get_product_by_id(db, productId)
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=f"Could not reach the database: {exc}",
        ) from exc

    if product is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"No product found with id '{productId}'.",
        )

    return ProductResponse(**product.model_dump())
