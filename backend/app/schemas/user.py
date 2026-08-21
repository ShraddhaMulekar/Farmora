from datetime import datetime

from pydantic import BaseModel


class UserCreate(BaseModel):
    display_name: str | None = None
    email: str | None = None


class UpdateUserRequest(BaseModel):
    display_name: str | None = None
    phone_number: str | None = None
    email: str | None = None
    photo_base64: str | None = None


class UserResponse(BaseModel):
    uid: str
    email: str | None
    display_name: str | None
    phone_number: str | None = None
    referral_code: str | None = None
    photo_base64: str | None = None
    created_at: datetime
