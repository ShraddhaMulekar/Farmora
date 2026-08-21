import uuid

from motor.motor_asyncio import AsyncIOMotorDatabase

COLLECTION_NAME = "addresses"


class AddressNotFoundError(Exception):
    pass


async def list_addresses(db: AsyncIOMotorDatabase, *, uid: str) -> list[dict]:
    document = await db[COLLECTION_NAME].find_one({"_id": uid})
    return document["addresses"] if document else []


async def save_address(db: AsyncIOMotorDatabase, *, uid: str, address: dict) -> list[dict]:
    document = await db[COLLECTION_NAME].find_one({"_id": uid})
    addresses = document["addresses"] if document else []

    new_address = {"addressId": uuid.uuid4().hex, **address}
    addresses.append(new_address)

    await db[COLLECTION_NAME].update_one(
        {"_id": uid},
        {"$set": {"addresses": addresses}},
        upsert=True,
    )

    return addresses


async def update_address(
    db: AsyncIOMotorDatabase,
    *,
    uid: str,
    address_id: str,
    address: dict,
) -> list[dict]:
    document = await db[COLLECTION_NAME].find_one({"_id": uid})
    if document is None:
        raise AddressNotFoundError()

    addresses = document["addresses"]
    existing = next((item for item in addresses if item["addressId"] == address_id), None)
    if existing is None:
        raise AddressNotFoundError()

    existing.update(address)

    await db[COLLECTION_NAME].update_one(
        {"_id": uid},
        {"$set": {"addresses": addresses}},
    )

    return addresses


async def delete_address(db: AsyncIOMotorDatabase, *, uid: str, address_id: str) -> list[dict]:
    document = await db[COLLECTION_NAME].find_one({"_id": uid})
    if document is None:
        raise AddressNotFoundError()

    addresses = [item for item in document["addresses"] if item["addressId"] != address_id]
    if len(addresses) == len(document["addresses"]):
        raise AddressNotFoundError()

    await db[COLLECTION_NAME].update_one(
        {"_id": uid},
        {"$set": {"addresses": addresses}},
    )

    return addresses
