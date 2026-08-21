from fastapi import APIRouter, Depends, HTTPException
from motor.motor_asyncio import AsyncIOMotorDatabase

from app.db.mongodb import get_database

router = APIRouter(tags=["database"])


@router.get("/health/db")
async def database_health_check(
    db: AsyncIOMotorDatabase = Depends(get_database),
) -> dict[str, str]:
    try:
        await db.command("ping")
    except Exception as exc:
        raise HTTPException(
            status_code=503,
            detail=f"Could not reach MongoDB: {exc}",
        ) from exc

    return {"status": "ok", "database": db.name}
