import { API_BASE_URL } from '../config/api';

export type Ticket = {
  ticketId: string;
  subject: string;
  message: string;
  status: 'open' | 'closed';
  createdAt: string;
};

export async function getTickets(idToken: string): Promise<Ticket[]> {
  const response = await fetch(`${API_BASE_URL}/tickets`, {
    headers: { Authorization: `Bearer ${idToken}` },
  });

  if (!response.ok) {
    throw new Error(`Could not load your support tickets (status ${response.status}).`);
  }

  const data = await response.json();
  return data.tickets;
}

export async function createTicket(idToken: string, subject: string, message: string): Promise<Ticket[]> {
  const response = await fetch(`${API_BASE_URL}/tickets`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({ subject, message }),
  });

  if (!response.ok) {
    throw new Error(`Could not submit your ticket (status ${response.status}).`);
  }

  const data = await response.json();
  return data.tickets;
}
