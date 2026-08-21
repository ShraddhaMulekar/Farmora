from fastapi import APIRouter, Depends

from app.core.security import get_current_user

router = APIRouter(tags=["protected"])


@router.get("/protected/ping")
def protected_ping(current_user: dict = Depends(get_current_user)) -> dict:
    return {
        "message": "You are authenticated.",
        "uid": current_user["uid"],
        "email": current_user.get("email"),
    }
