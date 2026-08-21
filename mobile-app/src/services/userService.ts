import { API_BASE_URL } from '../config/api';

export type UserProfile = {
  uid: string;
  email: string | null;
  display_name: string | null;
  phone_number: string | null;
  referral_code: string | null;
  photo_base64: string | null;
  created_at: string;
};

export type UpdateUserProfilePayload = {
  display_name?: string;
  phone_number?: string;
  email?: string;
  photo_base64?: string;
};

export type SyncUserProfilePayload = {
  display_name?: string;
  email?: string;
};

export async function syncUserProfile(
  idToken: string,
  payload?: SyncUserProfilePayload,
): Promise<UserProfile> {
  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}/users`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify(payload ?? {}),
    });
  } catch {
    throw new Error(
      `Could not reach the backend at ${API_BASE_URL}. Make sure it's running ` +
        `("uvicorn app.main:app --reload" from the backend/ folder) and that ` +
        'nothing (like a firewall) is blocking the connection.',
    );
  }

  if (!response.ok) {
    throw new Error(await toBackendErrorMessage(response));
  }

  return response.json();
}

export async function getMyProfile(idToken: string): Promise<UserProfile> {
  const response = await fetch(`${API_BASE_URL}/users/me`, {
    headers: { Authorization: `Bearer ${idToken}` },
  });

  if (!response.ok) {
    throw new Error(await toBackendErrorMessage(response));
  }

  return response.json();
}

export async function updateMyProfile(
  idToken: string,
  payload: UpdateUserProfilePayload,
): Promise<UserProfile> {
  const response = await fetch(`${API_BASE_URL}/users/me`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    throw new Error(await toBackendErrorMessage(response));
  }

  return response.json();
}

export async function deleteMyAccount(idToken: string): Promise<void> {
  const response = await fetch(`${API_BASE_URL}/users/me`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${idToken}` },
  });

  if (!response.ok) {
    throw new Error(await toBackendErrorMessage(response));
  }
}

async function toBackendErrorMessage(response: Response): Promise<string> {
  try {
    const body = await response.json();
    if (typeof body?.detail === 'string') {
      return body.detail;
    }
  } catch {
  }
  return `Could not reach the server (status ${response.status}). Please try again.`;
}
