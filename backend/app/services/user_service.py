import uuid
from datetime import datetime, timezone

from firebase_admin import auth as firebase_auth
from motor.motor_asyncio import AsyncIOMotorDatabase
from pymongo.errors import DuplicateKeyError

from app.models.user import UserDocument
from app.schemas.user import UserCreate

COLLECTION_NAME = "users"


class UserNotFoundError(Exception):
    pass


def _generate_referral_code() -> str:
    return uuid.uuid4().hex[:8].upper()


async def create_user(
    db: AsyncIOMotorDatabase,
    *,
    uid: str,
    email: str | None,
    phone_number: str | None,
    payload: UserCreate,
) -> tuple[UserDocument, bool]:
    resolved_email = email or payload.email
    now = datetime.now(timezone.utc)
    document = {
        "_id": uid,
        "email": resolved_email,
        "display_name": payload.display_name,
        "phone_number": phone_number,
        "referral_code": _generate_referral_code(),
        "created_at": now,
    }

    try:
        await db[COLLECTION_NAME].insert_one(document)
        created = True
    except DuplicateKeyError:
        created = False
        existing = await db[COLLECTION_NAME].find_one({"_id": uid})
        # A provider (phone/email) or display name can become available after
        # the profile document was first created -- e.g. linking a phone
        # number to an already-signed-in Google/email account. Pick up any
        # newly-available value rather than silently keeping the stale one.
        updates = {}
        if resolved_email and resolved_email != existing.get("email"):
            updates["email"] = resolved_email
        if phone_number and phone_number != existing.get("phone_number"):
            updates["phone_number"] = phone_number
        if payload.display_name and payload.display_name != existing.get("display_name"):
            updates["display_name"] = payload.display_name
        if updates:
            await db[COLLECTION_NAME].update_one({"_id": uid}, {"$set": updates})
            existing.update(updates)
        document = existing

    return UserDocument(**document), created


async def get_user_by_uid(db: AsyncIOMotorDatabase, uid: str) -> UserDocument | None:
    document = await db[COLLECTION_NAME].find_one({"_id": uid})
    if document is None:
        return None
    return UserDocument(**document)


async def update_user(db: AsyncIOMotorDatabase, *, uid: str, updates: dict) -> UserDocument:
    document = await db[COLLECTION_NAME].find_one({"_id": uid})
    if document is None:
        raise UserNotFoundError()

    fields_to_set = {key: value for key, value in updates.items() if value is not None}
    if fields_to_set:
        await db[COLLECTION_NAME].update_one({"_id": uid}, {"$set": fields_to_set})
        document.update(fields_to_set)

    return UserDocument(**document)


async def delete_user(db: AsyncIOMotorDatabase, *, uid: str) -> None:
    for collection_name in ("users", "carts", "addresses", "tickets"):
        await db[collection_name].delete_one({"_id": uid})

    try:
        firebase_auth.delete_user(uid)
    except firebase_auth.UserNotFoundError:
        pass
