from pydantic import BaseModel


class SaveAddressRequest(BaseModel):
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


class AddressResponse(BaseModel):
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


class AddressListResponse(BaseModel):
    addresses: list[AddressResponse]
