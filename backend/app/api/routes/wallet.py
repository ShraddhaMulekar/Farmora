from fastapi import APIRouter, Depends, HTTPException, status
from motor.motor_asyncio import AsyncIOMotorDatabase

from app.core.config import settings
from app.core.security import get_current_user
from app.db.mongodb import get_database
from app.schemas.wallet import (
    ConfirmRechargeRequest,
    CreateRechargeOrderRequest,
    CreateRechargeOrderResponse,
    WalletBalanceResponse,
)
from app.services import wallet_service

router = APIRouter(tags=["wallet"])


@router.get("/wallet/balance", response_model=WalletBalanceResponse)
async def get_wallet_balance_route(
    current_user: dict = Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_database),
) -> WalletBalanceResponse:
    try:
        balance = await wallet_service.get_balance(db, uid=current_user["uid"])
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=f"Could not reach the database: {exc}",
        ) from exc

    return WalletBalanceResponse(balance=balance)


@router.post("/wallet/recharge/order", response_model=CreateRechargeOrderResponse)
async def create_recharge_order_route(
    payload: CreateRechargeOrderRequest,
    current_user: dict = Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_database),
) -> CreateRechargeOrderResponse:
    try:
        order = await wallet_service.create_recharge_order(
            db,
            uid=current_user["uid"],
            amount=payload.amount,
        )
    except wallet_service.InvalidAmountError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Recharge amount must be greater than zero.",
        ) from exc
    except wallet_service.PaymentsNotConfiguredError as exc:
        raise HTTPException(
            status_code=status.HTTP_501_NOT_IMPLEMENTED,
            detail=(
                "Payments are not configured yet. Add RAZORPAY_KEY_ID and "
                "RAZORPAY_KEY_SECRET to the backend .env to enable wallet recharges."
            ),
        ) from exc
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=f"Could not create the payment order: {exc}",
        ) from exc

    return CreateRechargeOrderResponse(
        transactionId=order["transactionId"],
        razorpayOrderId=order["razorpayOrderId"],
        razorpayKeyId=settings.razorpay_key_id,
        amount=order["amount"],
    )


@router.post("/wallet/recharge/confirm", response_model=WalletBalanceResponse)
async def confirm_recharge_route(
    payload: ConfirmRechargeRequest,
    current_user: dict = Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_database),
) -> WalletBalanceResponse:
    try:
        balance = await wallet_service.confirm_recharge(
            db,
            uid=current_user["uid"],
            transaction_id=payload.transactionId,
            razorpay_order_id=payload.razorpayOrderId,
            razorpay_payment_id=payload.razorpayPaymentId,
            razorpay_signature=payload.razorpaySignature,
        )
    except wallet_service.SignatureVerificationError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Payment signature verification failed.",
        ) from exc
    except wallet_service.TransactionNotFoundError as exc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="No matching recharge transaction was found.",
        ) from exc
    except wallet_service.PaymentsNotConfiguredError as exc:
        raise HTTPException(
            status_code=status.HTTP_501_NOT_IMPLEMENTED,
            detail="Payments are not configured yet.",
        ) from exc
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=f"Could not confirm the payment: {exc}",
        ) from exc

    return WalletBalanceResponse(balance=balance)
