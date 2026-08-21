import { API_BASE_URL } from '../config/api';
import type { HomeData } from '../types/home';
import { withTimeout } from '../utils/withTimeout';

const HOME_DATA_TIMEOUT_MS = 15000;

export async function getHomeData(): Promise<HomeData> {
  const response = await withTimeout(
    fetch(`${API_BASE_URL}/home`),
    HOME_DATA_TIMEOUT_MS,
    'Loading the home page is taking too long. Check your internet connection and try again.',
  );

  if (!response.ok) {
    throw new Error(`Could not fetch home data (status ${response.status}).`);
  }

  return response.json();
}
