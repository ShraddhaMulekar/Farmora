from fastapi import APIRouter, Depends, HTTPException, status
from motor.motor_asyncio import AsyncIOMotorDatabase

from app.core.security import get_current_user
from app.db.mongodb import get_database
from app.schemas.order import OrdersListResponse, OrderResponse, PlaceOrderRequest, PlaceOrderResponse
from app.services import order_service, wallet_service

router = APIRouter(tags=["orders"])


def _to_order_response(order: dict) -> OrderResponse:
    return OrderResponse(**order)


@router.post("/orders/place", response_model=PlaceOrderResponse)
async def place_order_route(
    payload: PlaceOrderRequest,
    current_user: dict = Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_database),
) -> PlaceOrderResponse:
    try:
        order = await order_service.place_order(
            db,
            uid=current_user["uid"],
            address_id=payload.addressId,
        )
    except order_service.EmptyCartError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Your cart is empty, so there's nothing to order.",
        ) from exc
    except order_service.AddressNotFoundError as exc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="We couldn't find that delivery address. Please choose or add one again.",
        ) from exc
    except wallet_service.InsufficientBalanceError as exc:
        raise HTTPException(
            status_code=status.HTTP_402_PAYMENT_REQUIRED,
            detail=(
                f"Your wallet balance (₹{exc.available:.2f}) is less than the order "
                f"total (₹{exc.required:.2f}). Please add more money to your wallet."
            ),
        ) from exc
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=f"Could not place your order: {exc}",
        ) from exc

    return PlaceOrderResponse(
        order=_to_order_response(order),
        walletBalance=order["walletBalance"],
    )


@router.get("/orders", response_model=OrdersListResponse)
async def list_orders_route(
    current_user: dict = Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_database),
) -> OrdersListResponse:
    try:
        orders = await order_service.list_orders(db, uid=current_user["uid"])
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=f"Could not reach the database: {exc}",
        ) from exc

    return OrdersListResponse(orders=[_to_order_response(order) for order in orders])
