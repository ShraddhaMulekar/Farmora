import Geolocation from '@react-native-community/geolocation';
import { PermissionsAndroid, Platform } from 'react-native';

export type Coordinates = {
  latitude: number;
  longitude: number;
};

export async function requestLocationPermission(): Promise<boolean> {
  if (Platform.OS !== 'android') {
    return true;
  }

  try {
    const granted = await PermissionsAndroid.request(
      PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION,
      {
        title: 'Location permission',
        message: '85 East needs your location to suggest a delivery address.',
        buttonPositive: 'Allow',
        buttonNegative: 'Deny',
      },
    );

    return granted === PermissionsAndroid.RESULTS.GRANTED;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(`[requestLocationPermission] ${message}`);
  }
}

type GeolocationOptions = {
  enableHighAccuracy: boolean;
  timeout: number;
  maximumAge: number;
};

function attemptGetCurrentPosition(options: GeolocationOptions): Promise<Coordinates> {
  return new Promise((resolve, reject) => {
    if (!Geolocation || typeof Geolocation.getCurrentPosition !== 'function') {
      reject(
        new Error(
          '[getCurrentPosition] Location module is not available on this build. ' +
            'Close the app fully, run "npm install" again, then rebuild with ' +
            '"npx react-native run-android" (a JS reload is not enough for this module).',
        ),
      );
      return;
    }

    try {
      Geolocation.getCurrentPosition(
        position => {
          resolve({
            latitude: position.coords.latitude,
            longitude: position.coords.longitude,
          });
        },
        error => {
          reject(new Error(error.message || 'Could not get your current location.'));
        },
        options,
      );
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      reject(new Error(message));
    }
  });
}

function firstToResolve(attempts: Promise<Coordinates>[]): Promise<Coordinates> {
  return new Promise((resolve, reject) => {
    let pending = attempts.length;
    let firstRejection: unknown;

    attempts.forEach(attempt => {
      attempt.then(resolve, error => {
        if (firstRejection === undefined) {
          firstRejection = error;
        }
        pending -= 1;
        if (pending === 0) {
          reject(firstRejection);
        }
      });
    });
  });
}

/**
 * Gets the device's current position. A high-accuracy GPS fix can take much
 * longer than a network-based fix indoors or with a weak signal, so both are
 * requested at once (accepting a recent cached fix instantly if one exists)
 * and whichever resolves first wins, instead of waiting on one before trying
 * the other.
 */
export async function getCurrentPosition(): Promise<Coordinates> {
  try {
    return await firstToResolve([
      attemptGetCurrentPosition({ enableHighAccuracy: false, timeout: 6000, maximumAge: 30000 }),
      attemptGetCurrentPosition({ enableHighAccuracy: true, timeout: 8000, maximumAge: 30000 }),
    ]);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    const isTimeout = /timed? ?out/i.test(message);
    throw new Error(
      isTimeout
        ? "Could not detect your location -- make sure Location is turned on for this device " +
          '(Settings > Location) and that you have a clear view of the sky or a Wi-Fi/mobile signal, ' +
          'then try again. You can also search for your address or pick it on the map instead.'
        : `[getCurrentPosition] ${message}`,
    );
  }
}
