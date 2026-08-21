from datetime import datetime

from pydantic import BaseModel


class CreateTicketRequest(BaseModel):
    subject: str
    message: str


class TicketResponse(BaseModel):
    ticketId: str
    subject: str
    message: str
    status: str
    createdAt: datetime


class TicketListResponse(BaseModel):
    tickets: list[TicketResponse]
