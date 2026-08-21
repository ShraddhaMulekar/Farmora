from fastapi import APIRouter, Depends, HTTPException, status
from motor.motor_asyncio import AsyncIOMotorDatabase

from app.core.security import get_current_user
from app.db.mongodb import get_database
from app.schemas.address import AddressListResponse, AddressResponse, SaveAddressRequest
from app.services import address_service

router = APIRouter(tags=["addresses"])


@router.get("/addresses", response_model=AddressListResponse)
async def list_addresses_route(
    current_user: dict = Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_database),
) -> AddressListResponse:
    try:
        addresses = await address_service.list_addresses(db, uid=current_user["uid"])
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=f"Could not reach the database: {exc}",
        ) from exc

    return AddressListResponse(addresses=[AddressResponse(**item) for item in addresses])


@router.post("/addresses", response_model=AddressListResponse)
async def save_address_route(
    payload: SaveAddressRequest,
    current_user: dict = Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_database),
) -> AddressListResponse:
    try:
        addresses = await address_service.save_address(
            db,
            uid=current_user["uid"],
            address=payload.model_dump(),
        )
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=f"Could not reach the database: {exc}",
        ) from exc

    return AddressListResponse(addresses=[AddressResponse(**item) for item in addresses])


@router.put("/addresses/{addressId}", response_model=AddressListResponse)
async def update_address_route(
    addressId: str,
    payload: SaveAddressRequest,
    current_user: dict = Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_database),
) -> AddressListResponse:
    try:
        addresses = await address_service.update_address(
            db,
            uid=current_user["uid"],
            address_id=addressId,
            address=payload.model_dump(),
        )
    except address_service.AddressNotFoundError as exc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"No address found with id '{addressId}'.",
        ) from exc
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=f"Could not reach the database: {exc}",
        ) from exc

    return AddressListResponse(addresses=[AddressResponse(**item) for item in addresses])


@router.delete("/addresses/{addressId}", response_model=AddressListResponse)
async def delete_address_route(
    addressId: str,
    current_user: dict = Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_database),
) -> AddressListResponse:
    try:
        addresses = await address_service.delete_address(
            db,
            uid=current_user["uid"],
            address_id=addressId,
        )
    except address_service.AddressNotFoundError as exc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"No address found with id '{addressId}'.",
        ) from exc
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=f"Could not reach the database: {exc}",
        ) from exc

    return AddressListResponse(addresses=[AddressResponse(**item) for item in addresses])
