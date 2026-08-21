import { API_BASE_URL } from '../config/api';

const NOMINATIM_BASE_URL = 'https://nominatim.openstreetmap.org';
const NOMINATIM_HEADERS = {
  'User-Agent': '85EastApp/1.0 (delivery address lookup)',
};
const NOMINATIM_TIMEOUT_MS = 8000;

function fetchWithTimeout(url: string, timeoutMs: number): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  return fetch(url, { headers: NOMINATIM_HEADERS, signal: controller.signal }).finally(() => clearTimeout(timer));
}

function toErrorMessage(error: unknown): string {
  if (error instanceof Error && error.name === 'AbortError') {
    return 'The request took too long. Check your internet connection and try again.';
  }
  return error instanceof Error ? error.message : String(error);
}

export type LocationSuggestion = {
  displayName: string;
  latitude: number;
  longitude: number;
  street?: string;
  city?: string;
  state?: string;
};

type NominatimAddress = {
  road?: string;
  pedestrian?: string;
  neighbourhood?: string;
  suburb?: string;
  city_district?: string;
  city?: string;
  town?: string;
  village?: string;
  county?: string;
  state?: string;
};

function deriveStreet(address: NominatimAddress | undefined): string | undefined {
  if (!address) {
    return undefined;
  }
  const road = address.road ?? address.pedestrian;
  const area = address.neighbourhood ?? address.suburb ?? address.city_district;
  const parts = [road, area].filter((part): part is string => Boolean(part));
  return parts.length > 0 ? parts.join(', ') : undefined;
}

function deriveCity(address: NominatimAddress | undefined): string | undefined {
  return address?.city ?? address?.town ?? address?.village ?? address?.county;
}

function deriveState(address: NominatimAddress | undefined): string | undefined {
  return address?.state;
}

export async function searchLocation(query: string): Promise<LocationSuggestion[]> {
  const trimmed = query.trim();
  if (!trimmed) {
    return [];
  }

  try {
    const url = `${NOMINATIM_BASE_URL}/search?format=jsonv2&limit=8&addressdetails=1&q=${encodeURIComponent(trimmed)}`;
    const response = await fetchWithTimeout(url, NOMINATIM_TIMEOUT_MS);

    if (!response.ok) {
      throw new Error(`Could not search for that location (status ${response.status}).`);
    }

    const data = (await response.json()) as Array<{
      display_name: string;
      lat: string;
      lon: string;
      address?: NominatimAddress;
    }>;
    return data.map(item => ({
      displayName: item.display_name,
      latitude: parseFloat(item.lat),
      longitude: parseFloat(item.lon),
      street: deriveStreet(item.address),
      city: deriveCity(item.address),
      state: deriveState(item.address),
    }));
  } catch (error) {
    throw new Error(`[searchLocation] ${toErrorMessage(error)}`);
  }
}

export type ReverseGeocodeResult = {
  displayName: string;
  street?: string;
  city?: string;
  state?: string;
};

export async function reverseGeocode(latitude: number, longitude: number): Promise<ReverseGeocodeResult> {
  try {
    const url = `${NOMINATIM_BASE_URL}/reverse?format=jsonv2&lat=${latitude}&lon=${longitude}&addressdetails=1`;
    const response = await fetchWithTimeout(url, NOMINATIM_TIMEOUT_MS);

    if (!response.ok) {
      throw new Error(`Could not look up that address (status ${response.status}).`);
    }

    const data = (await response.json()) as { display_name?: string; address?: NominatimAddress };
    const displayName =
      data && typeof data.display_name === 'string' && data.display_name.length > 0
        ? data.display_name
        : `${Number(latitude).toFixed(5)}, ${Number(longitude).toFixed(5)}`;
    return {
      displayName,
      street: deriveStreet(data?.address),
      city: deriveCity(data?.address),
      state: deriveState(data?.address),
    };
  } catch (error) {
    throw new Error(`[reverseGeocode] ${toErrorMessage(error)}`);
  }
}

export type SavedAddress = {
  addressId: string;
  formattedAddress: string;
  apartment: string;
  towerBlock?: string;
  houseNumber: string;
  floor?: string;
  street: string;
  city?: string;
  state?: string;
  landmark?: string;
  contactNumber: string;
  contactName: string;
  latitude?: number;
  longitude?: number;
};

export type SaveAddressPayload = Omit<SavedAddress, 'addressId'>;

export async function saveAddress(
  idToken: string,
  payload: SaveAddressPayload,
): Promise<SavedAddress[]> {
  const response = await fetch(`${API_BASE_URL}/addresses`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    throw new Error(`Could not save this address (status ${response.status}).`);
  }

  const data = await response.json();
  return data.addresses;
}

export async function getAddresses(idToken: string): Promise<SavedAddress[]> {
  const response = await fetch(`${API_BASE_URL}/addresses`, {
    headers: {
      Authorization: `Bearer ${idToken}`,
    },
  });

  if (!response.ok) {
    throw new Error(`Could not load your addresses (status ${response.status}).`);
  }

  const data = await response.json();
  return data.addresses;
}

export async function updateAddress(
  idToken: string,
  addressId: string,
  payload: SaveAddressPayload,
): Promise<SavedAddress[]> {
  const response = await fetch(`${API_BASE_URL}/addresses/${addressId}`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    throw new Error(`Could not update this address (status ${response.status}).`);
  }

  const data = await response.json();
  return data.addresses;
}

export async function deleteAddress(idToken: string, addressId: string): Promise<SavedAddress[]> {
  const response = await fetch(`${API_BASE_URL}/addresses/${addressId}`, {
    method: 'DELETE',
    headers: {
      Authorization: `Bearer ${idToken}`,
    },
  });

  if (!response.ok) {
    throw new Error(`Could not remove this address (status ${response.status}).`);
  }

  const data = await response.json();
  return data.addresses;
}
