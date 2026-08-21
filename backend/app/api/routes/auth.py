from fastapi import APIRouter, HTTPException, status

from app.schemas.auth import CheckEmailRequest, CheckEmailResponse
from app.services import auth_service

router = APIRouter(tags=["auth"])


@router.post("/auth/check-email", response_model=CheckEmailResponse)
async def check_email_route(payload: CheckEmailRequest) -> CheckEmailResponse:
    try:
        exists = await auth_service.email_exists(payload.email)
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=f"Could not check this email right now: {exc}",
        ) from exc

    return CheckEmailResponse(exists=exists)
