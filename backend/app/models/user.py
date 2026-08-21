from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field


class UserDocument(BaseModel):
    uid: str = Field(alias="_id")
    email: str | None = None
    display_name: str | None = None
    phone_number: str | None = None
    referral_code: str | None = None
    photo_base64: str | None = None
    created_at: datetime

    model_config = ConfigDict(populate_by_name=True)
