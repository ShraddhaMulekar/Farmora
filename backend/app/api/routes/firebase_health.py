import firebase_admin
from fastapi import APIRouter, HTTPException

router = APIRouter(tags=["firebase"])


@router.get("/health/firebase")
def firebase_health_check() -> dict[str, str]:
    try:
        app = firebase_admin.get_app()
    except ValueError as exc:
        raise HTTPException(
            status_code=503,
            detail=(
                "Firebase Admin SDK is not initialized - check that "
                "FIREBASE_CREDENTIALS_PATH in .env points at a real "
                f"service account key file. ({exc})"
            ),
        ) from exc

    return {"status": "ok", "project_id": app.project_id}
