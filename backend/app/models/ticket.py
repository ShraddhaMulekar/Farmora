from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field


class Ticket(BaseModel):
    ticketId: str
    subject: str
    message: str
    status: str = "open"
    createdAt: datetime


class TicketDocument(BaseModel):
    uid: str = Field(alias="_id")
    tickets: list[Ticket] = []

    model_config = ConfigDict(populate_by_name=True)
