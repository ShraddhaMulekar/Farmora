from fastapi import APIRouter, Depends, HTTPException, status
from motor.motor_asyncio import AsyncIOMotorDatabase

from app.core.security import get_current_user
from app.db.mongodb import get_database
from app.schemas.user import UpdateUserRequest, UserCreate, UserResponse
from app.services import user_service

router = APIRouter(tags=["users"])


@router.post("/users", response_model=UserResponse)
async def create_user_route(
    payload: UserCreate,
    current_user: dict = Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_database),
) -> UserResponse:
    user, _created = await user_service.create_user(
        db,
        uid=current_user["uid"],
        email=current_user.get("email"),
        phone_number=current_user.get("phone_number"),
        payload=payload,
    )
    return UserResponse(**user.model_dump(by_alias=False))


@router.get("/users/me", response_model=UserResponse)
async def get_my_profile(
    current_user: dict = Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_database),
) -> UserResponse:
    user = await user_service.get_user_by_uid(db, uid=current_user["uid"])
    if user is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="No profile found for this account yet. Call POST /users first.",
        )
    return UserResponse(**user.model_dump(by_alias=False))


@router.put("/users/me", response_model=UserResponse)
async def update_my_profile(
    payload: UpdateUserRequest,
    current_user: dict = Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_database),
) -> UserResponse:
    try:
        user = await user_service.update_user(
            db,
            uid=current_user["uid"],
            updates=payload.model_dump(),
        )
    except user_service.UserNotFoundError as exc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="No profile found for this account yet. Call POST /users first.",
        ) from exc
    return UserResponse(**user.model_dump(by_alias=False))


@router.delete("/users/me", status_code=status.HTTP_204_NO_CONTENT)
async def delete_my_account(
    current_user: dict = Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_database),
) -> None:
    await user_service.delete_user(db, uid=current_user["uid"])
