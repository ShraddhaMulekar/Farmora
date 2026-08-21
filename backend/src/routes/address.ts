import { Hono } from 'hono';
import { z } from 'zod';

import { deleteAddress, listAddresses, saveAddress, updateAddress } from '../services/address';
import { AddressNotFoundError } from '../services/errors';
import { requireUser } from '../lib/auth';
import { as503, httpError } from '../lib/http';
import { parseBody } from '../lib/validate';
import type { AppBindings } from '../types';

/** Port of address.py. All routes authenticated; each returns the full list. */

export const addressRoutes = new Hono<AppBindings>();

addressRoutes.use('/addresses', requireUser);
addressRoutes.use('/addresses/*', requireUser);

// Optional fields default to null rather than being omitted, so a PUT clears
// anything the client left out -- matching Pydantic's model_dump().
const saveAddressSchema = z.object({
  formattedAddress: z.string(),
  apartment: z.string(),
  towerBlock: z.string().nullish().default(null),
  houseNumber: z.string(),
  floor: z.string().nullish().default(null),
  street: z.string(),
  city: z.string().nullish().default(null),
  state: z.string().nullish().default(null),
  landmark: z.string().nullish().default(null),
  contactNumber: z.string(),
  contactName: z.string(),
  latitude: z.number().nullish().default(null),
  longitude: z.number().nullish().default(null),
});

/** Normalises undefined to null so the stored shape is always complete. */
function toAddressInput(payload: z.output<typeof saveAddressSchema>) {
  return {
    formattedAddress: payload.formattedAddress,
    apartment: payload.apartment,
    towerBlock: payload.towerBlock ?? null,
    houseNumber: payload.houseNumber,
    floor: payload.floor ?? null,
    street: payload.street,
    city: payload.city ?? null,
    state: payload.state ?? null,
    landmark: payload.landmark ?? null,
    contactNumber: payload.contactNumber,
    contactName: payload.contactName,
    latitude: payload.latitude ?? null,
    longitude: payload.longitude ?? null,
  };
}

addressRoutes.get('/addresses', async (c) => {
  const addresses = await as503('Could not reach the database', () =>
    listAddresses(c.get('db'), c.get('user').uid),
  );
  return c.json({ addresses });
});

addressRoutes.post('/addresses', async (c) => {
  const payload = await parseBody(c, saveAddressSchema);
  const addresses = await as503('Could not reach the database', () =>
    saveAddress(c.get('db'), c.get('user').uid, toAddressInput(payload)),
  );
  return c.json({ addresses });
});

addressRoutes.put('/addresses/:addressId', async (c) => {
  const addressId = c.req.param('addressId');
  const payload = await parseBody(c, saveAddressSchema);

  const addresses = await as503('Could not reach the database', async () => {
    try {
      return await updateAddress(
        c.get('db'),
        c.get('user').uid,
        addressId,
        toAddressInput(payload),
      );
    } catch (err) {
      if (err instanceof AddressNotFoundError) {
        throw httpError(404, `No address found with id '${addressId}'.`);
      }
      throw err;
    }
  });

  return c.json({ addresses });
});

addressRoutes.delete('/addresses/:addressId', async (c) => {
  const addressId = c.req.param('addressId');

  const addresses = await as503('Could not reach the database', async () => {
    try {
      return await deleteAddress(c.get('db'), c.get('user').uid, addressId);
    } catch (err) {
      if (err instanceof AddressNotFoundError) {
        throw httpError(404, `No address found with id '${addressId}'.`);
      }
      throw err;
    }
  });

  return c.json({ addresses });
});
