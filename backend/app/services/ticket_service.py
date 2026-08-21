import uuid
from datetime import datetime, timezone

from motor.motor_asyncio import AsyncIOMotorDatabase

COLLECTION_NAME = "tickets"


async def list_tickets(db: AsyncIOMotorDatabase, *, uid: str) -> list[dict]:
    document = await db[COLLECTION_NAME].find_one({"_id": uid})
    return document["tickets"] if document else []


async def create_ticket(db: AsyncIOMotorDatabase, *, uid: str, subject: str, message: str) -> list[dict]:
    document = await db[COLLECTION_NAME].find_one({"_id": uid})
    tickets = document["tickets"] if document else []

    new_ticket = {
        "ticketId": uuid.uuid4().hex,
        "subject": subject,
        "message": message,
        "status": "open",
        "createdAt": datetime.now(timezone.utc),
    }
    tickets.append(new_ticket)

    await db[COLLECTION_NAME].update_one(
        {"_id": uid},
        {"$set": {"tickets": tickets}},
        upsert=True,
    )

    return tickets
