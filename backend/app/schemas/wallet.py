from pydantic import BaseModel


class WalletBalanceResponse(BaseModel):
    balance: float


class CreateRechargeOrderRequest(BaseModel):
    amount: float


class CreateRechargeOrderResponse(BaseModel):
    transactionId: str
    razorpayOrderId: str
    razorpayKeyId: str
    amount: float
    currency: str = "INR"


class ConfirmRechargeRequest(BaseModel):
    transactionId: str
    razorpayOrderId: str
    razorpayPaymentId: str
    razorpaySignature: str
