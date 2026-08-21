from fastapi import APIRouter, Depends, HTTPException, status
from motor.motor_asyncio import AsyncIOMotorDatabase

from app.core.security import get_current_user
from app.db.mongodb import get_database
from app.schemas.cart import (
    AddToCartRequest,
    CartItemResponse,
    CartResponse,
    UpdateCartItemRequest,
)
from app.services import cart_service

router = APIRouter(tags=["cart"])


def _to_response(cart) -> CartResponse:
    return CartResponse(items=[CartItemResponse(**item.model_dump()) for item in cart.items])


@router.post("/cart", response_model=CartResponse)
async def add_to_cart_route(
    payload: AddToCartRequest,
    current_user: dict = Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_database),
) -> CartResponse:
    try:
        cart = await cart_service.add_to_cart(
            db,
            uid=current_user["uid"],
            product_id=payload.productId,
            quantity=payload.quantity,
            frequency=payload.frequency,
            delivery_date=payload.deliveryDate,
            custom_quantities=payload.customQuantities,
            interval_days=payload.intervalDays,
        )
    except cart_service.ProductNotFoundError as exc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"No product found with id '{payload.productId}'.",
        ) from exc
    except cart_service.OutOfStockError as exc:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"'{payload.productId}' is out of stock.",
        ) from exc
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=f"Could not reach the database: {exc}",
        ) from exc

    return _to_response(cart)


@router.get("/cart", response_model=CartResponse)
async def get_cart_route(
    current_user: dict = Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_database),
) -> CartResponse:
    try:
        cart = await cart_service.get_cart(db, uid=current_user["uid"])
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=f"Could not reach the database: {exc}",
        ) from exc

    return _to_response(cart)


@router.put("/cart/{productId}", response_model=CartResponse)
async def update_cart_item_route(
    productId: str,
    payload: UpdateCartItemRequest,
    current_user: dict = Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_database),
) -> CartResponse:
    try:
        cart = await cart_service.update_item(
            db,
            uid=current_user["uid"],
            product_id=productId,
            quantity=payload.quantity,
            frequency=payload.frequency,
            delivery_date=payload.deliveryDate,
            custom_quantities=payload.customQuantities,
            interval_days=payload.intervalDays,
            is_paused=payload.isPaused,
        )
    except cart_service.ItemNotFoundError as exc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"'{productId}' is not in your cart.",
        ) from exc
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=f"Could not reach the database: {exc}",
        ) from exc

    return _to_response(cart)


@router.delete("/cart/{productId}", response_model=CartResponse)
async def remove_cart_item_route(
    productId: str,
    current_user: dict = Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_database),
) -> CartResponse:
    try:
        cart = await cart_service.remove_item(
            db,
            uid=current_user["uid"],
            product_id=productId,
        )
    except cart_service.ItemNotFoundError as exc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"'{productId}' is not in your cart.",
        ) from exc
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=f"Could not reach the database: {exc}",
        ) from exc

    return _to_response(cart)


@router.delete("/cart", response_model=CartResponse)
async def clear_cart_route(
    current_user: dict = Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_database),
) -> CartResponse:
    try:
        cart = await cart_service.clear_cart(db, uid=current_user["uid"])
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=f"Could not reach the database: {exc}",
        ) from exc

    return _to_response(cart)
