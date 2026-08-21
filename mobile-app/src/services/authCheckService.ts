import { API_BASE_URL } from '../config/api';

export async function checkEmailExists(email: string): Promise<boolean> {
  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}/auth/check-email`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email }),
    });
  } catch {
    throw new Error(
      `Could not reach the backend at ${API_BASE_URL} to check this email. Make sure it's running and reachable.`,
    );
  }

  if (!response.ok) {
    throw new Error(`Could not check this email right now (status ${response.status}).`);
  }

  const data = await response.json();
  return Boolean(data.exists);
}
