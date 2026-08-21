from pydantic import BaseModel, ConfigDict, Field


class WalletTransaction(BaseModel):
    transactionId: str
    amount: float
    status: str
    razorpayOrderId: str | None = None
    razorpayPaymentId: str | None = None
    reference: str | None = None


class WalletDocument(BaseModel):
    uid: str = Field(alias="_id")
    balance: float = 0
    transactions: list[WalletTransaction] = []

    model_config = ConfigDict(populate_by_name=True)
