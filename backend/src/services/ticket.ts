import { rows, selectAll, stmt, text, type Row } from '../lib/d1';

/** Port of ticket_service.py. One row per ticket, ordered by `seq`. */

const LIST_SQL = `SELECT ticket_id, subject, message, status, created_at
                    FROM tickets
                   WHERE uid = ?
                   ORDER BY seq`;

export interface Ticket {
  ticketId: string;
  subject: string;
  message: string;
  status: string;
  /** ISO 8601. */
  createdAt: string;
}

function toTicket(row: Row): Ticket {
  return {
    ticketId: text(row.ticket_id),
    subject: text(row.subject),
    message: text(row.message),
    status: text(row.status, 'open'),
    createdAt: text(row.created_at),
  };
}

export async function listTickets(db: D1Database, uid: string): Promise<Ticket[]> {
  return (await selectAll(db, LIST_SQL, uid)).map(toTicket);
}

export async function createTicket(
  db: D1Database,
  uid: string,
  subject: string,
  message: string,
): Promise<Ticket[]> {
  // Insert and read-back in one transaction, so two tickets raised at the same
  // moment both survive and both responses show a consistent list.
  const [, listed] = await db.batch<Row>([
    stmt(
      db,
      `INSERT INTO tickets (ticket_id, uid, subject, message, status, created_at)
       VALUES (?, ?, ?, ?, 'open', ?)`,
      crypto.randomUUID().replace(/-/g, ''),
      uid,
      subject,
      message,
      new Date().toISOString(),
    ),
    stmt(db, LIST_SQL, uid),
  ]);

  return rows(listed).map(toTicket);
}
