import { changes, numOrNull, rows, selectAll, stmt, text, textOrNull, type Row } from '../lib/d1';
import { AddressNotFoundError } from './errors';

/**
 * Port of address_service.py. One row per address, ordered by `seq` so the list
 * keeps the order of the JSON array it replaced.
 *
 * Every mutation answers with the user's full list, exactly as before, and does
 * it in a single batch -- the write and the read-back share one transaction, so
 * a concurrent request can't produce a list that never existed.
 */

export interface AddressInput {
  formattedAddress: string;
  apartment: string;
  towerBlock: string | null;
  houseNumber: string;
  floor: string | null;
  street: string;
  city: string | null;
  state: string | null;
  landmark: string | null;
  contactNumber: string;
  contactName: string;
  latitude: number | null;
  longitude: number | null;
}

export interface Address extends AddressInput {
  addressId: string;
}

const COLUMNS = `address_id, formatted_address, apartment, tower_block, house_number, floor,
                 street, city, state, landmark, contact_number, contact_name, latitude, longitude`;

const LIST_SQL = `SELECT ${COLUMNS} FROM addresses WHERE uid = ? ORDER BY seq`;

/** Mirrors AddressResponse: every optional field present, defaulting to null. */
function toAddress(row: Row): Address {
  return {
    addressId: text(row.address_id),
    formattedAddress: text(row.formatted_address),
    apartment: text(row.apartment),
    towerBlock: textOrNull(row.tower_block),
    houseNumber: text(row.house_number),
    floor: textOrNull(row.floor),
    street: text(row.street),
    city: textOrNull(row.city),
    state: textOrNull(row.state),
    landmark: textOrNull(row.landmark),
    contactNumber: text(row.contact_number),
    contactName: text(row.contact_name),
    latitude: numOrNull(row.latitude),
    longitude: numOrNull(row.longitude),
  };
}

/** The address fields in the fixed order both the INSERT and UPDATE bind them. */
function values(address: AddressInput): unknown[] {
  return [
    address.formattedAddress,
    address.apartment,
    address.towerBlock,
    address.houseNumber,
    address.floor,
    address.street,
    address.city,
    address.state,
    address.landmark,
    address.contactNumber,
    address.contactName,
    address.latitude,
    address.longitude,
  ];
}

export async function listAddresses(db: D1Database, uid: string): Promise<Address[]> {
  return (await selectAll(db, LIST_SQL, uid)).map(toAddress);
}

export async function saveAddress(
  db: D1Database,
  uid: string,
  address: AddressInput,
): Promise<Address[]> {
  const [, listed] = await db.batch<Row>([
    stmt(
      db,
      `INSERT INTO addresses (
         address_id, uid, formatted_address, apartment, tower_block, house_number, floor,
         street, city, state, landmark, contact_number, contact_name, latitude, longitude
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      crypto.randomUUID().replace(/-/g, ''),
      uid,
      ...values(address),
    ),
    stmt(db, LIST_SQL, uid),
  ]);

  return rows(listed).map(toAddress);
}

export async function updateAddress(
  db: D1Database,
  uid: string,
  addressId: string,
  address: AddressInput,
): Promise<Address[]> {
  // A PUT replaces the whole address, so unsupplied optional fields are cleared
  // rather than retained -- matching model_dump()'s all-keys-present behaviour.
  const [updated, listed] = await db.batch<Row>([
    stmt(
      db,
      `UPDATE addresses SET
         formatted_address = ?, apartment = ?, tower_block = ?, house_number = ?, floor = ?,
         street = ?, city = ?, state = ?, landmark = ?, contact_number = ?, contact_name = ?,
         latitude = ?, longitude = ?
       WHERE address_id = ? AND uid = ?`,
      ...values(address),
      addressId,
      uid,
    ),
    stmt(db, LIST_SQL, uid),
  ]);

  // The `uid` in the WHERE clause is what stops one user editing another's
  // address: a mismatch changes no rows and reads as "not found".
  if (changes(updated) === 0) throw new AddressNotFoundError();
  return rows(listed).map(toAddress);
}

export async function deleteAddress(
  db: D1Database,
  uid: string,
  addressId: string,
): Promise<Address[]> {
  const [deleted, listed] = await db.batch<Row>([
    stmt(db, 'DELETE FROM addresses WHERE address_id = ? AND uid = ?', addressId, uid),
    stmt(db, LIST_SQL, uid),
  ]);

  if (changes(deleted) === 0) throw new AddressNotFoundError();
  return rows(listed).map(toAddress);
}
