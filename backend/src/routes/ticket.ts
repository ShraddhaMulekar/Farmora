import { Hono } from 'hono';
import { z } from 'zod';

import { createTicket, listTickets } from '../services/ticket';
import { requireUser } from '../lib/auth';
import { as503 } from '../lib/http';
import { parseBody } from '../lib/validate';
import type { AppBindings } from '../types';

/** Port of ticket.py. */

export const ticketRoutes = new Hono<AppBindings>();

ticketRoutes.use('/tickets', requireUser);

const createTicketSchema = z.object({
  subject: z.string(),
  message: z.string(),
});

ticketRoutes.get('/tickets', async (c) => {
  const tickets = await as503('Could not reach the database', () =>
    listTickets(c.get('db'), c.get('user').uid),
  );
  return c.json({ tickets });
});

ticketRoutes.post('/tickets', async (c) => {
  const payload = await parseBody(c, createTicketSchema);
  const tickets = await as503('Could not reach the database', () =>
    createTicket(c.get('db'), c.get('user').uid, payload.subject, payload.message),
  );
  return c.json({ tickets });
});
