from pydantic import BaseModel, ConfigDict, Field


class Address(BaseModel):
    addressId: str
    formattedAddress: str
    apartment: str
    towerBlock: str | None = None
    houseNumber: str
    floor: str | None = None
    street: str
    city: str | None = None
    state: str | None = None
    landmark: str | None = None
    contactNumber: str
    contactName: str
    latitude: float | None = None
    longitude: float | None = None


class AddressBookDocument(BaseModel):
    uid: str = Field(alias="_id")
    addresses: list[Address] = []

    model_config = ConfigDict(populate_by_name=True)
