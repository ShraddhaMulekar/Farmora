from fastapi import APIRouter, Depends, HTTPException, status
from motor.motor_asyncio import AsyncIOMotorDatabase

from app.core.security import get_current_user
from app.db.mongodb import get_database
from app.schemas.ticket import CreateTicketRequest, TicketListResponse, TicketResponse
from app.services import ticket_service

router = APIRouter(tags=["tickets"])


def _to_response(tickets: list[dict]) -> TicketListResponse:
    return TicketListResponse(tickets=[TicketResponse(**item) for item in tickets])


@router.get("/tickets", response_model=TicketListResponse)
async def list_tickets_route(
    current_user: dict = Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_database),
) -> TicketListResponse:
    try:
        tickets = await ticket_service.list_tickets(db, uid=current_user["uid"])
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=f"Could not reach the database: {exc}",
        ) from exc

    return _to_response(tickets)


@router.post("/tickets", response_model=TicketListResponse)
async def create_ticket_route(
    payload: CreateTicketRequest,
    current_user: dict = Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_database),
) -> TicketListResponse:
    try:
        tickets = await ticket_service.create_ticket(
            db,
            uid=current_user["uid"],
            subject=payload.subject,
            message=payload.message,
        )
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=f"Could not reach the database: {exc}",
        ) from exc

    return _to_response(tickets)
