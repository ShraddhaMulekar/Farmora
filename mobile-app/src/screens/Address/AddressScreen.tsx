import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import WebView, { WebViewMessageEvent } from 'react-native-webview';
import AppButton from '../../components/AppButton';
import AppTextInput from '../../components/AppTextInput';
import { useAuth } from '../../hooks/useAuth';
import { ROUTES } from '../../navigation/routes';
import type { RootScreenProps } from '../../navigation/types';
import { reverseGeocode, saveAddress, searchLocation, updateAddress } from '../../services/addressService';
import type { LocationSuggestion } from '../../services/addressService';
import { getMyProfile } from '../../services/userService';
import { getCurrentPosition, requestLocationPermission } from '../../utils/location';
import { stripIndianCountryCode } from '../../utils/validation';
import { withTimeout } from '../../utils/withTimeout';

const SEARCH_DEBOUNCE_MS = 400;
const SAVE_TIMEOUT_MS = 15000;

// Bengaluru city centre — used only as a starting point for the map picker when
// the device's current location hasn't been detected yet.
const DEFAULT_MAP_CENTER = { latitude: 12.9716, longitude: 77.5946 };

function coordinateLabel(latitude: number, longitude: number): string {
  return `Current location (${latitude.toFixed(5)}, ${longitude.toFixed(5)})`;
}

type Step = 'choice' | 'search' | 'map' | 'form';

type FormErrors = {
  apartment?: string;
  houseNumber?: string;
  street?: string;
  contactNumber?: string;
  contactName?: string;
};

function buildLeafletHtml(center: { latitude: number; longitude: number }): string {
  return `<!DOCTYPE html>
<html>
<head>
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
  <link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" />
  <style>html, body, #map { height: 100%; margin: 0; padding: 0; }</style>
</head>
<body>
  <div id="map"></div>
  <script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
  <script>
    var map = L.map('map', { zoomControl: false }).setView([${center.latitude}, ${center.longitude}], 16);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap contributors'
    }).addTo(map);

    function sendCenter() {
      var c = map.getCenter();
      window.ReactNativeWebView.postMessage(JSON.stringify({ latitude: c.lat, longitude: c.lng }));
    }
    map.on('moveend', sendCenter);
    sendCenter();
  </script>
</body>
</html>`;
}

function AddressScreen({ navigation, route }: RootScreenProps<'Address'>) {
  const { user } = useAuth();
  const editAddress = route.params?.editAddress;
  const isManageMode = route.params?.mode === 'manage' || Boolean(editAddress);
  const [step, setStep] = useState<Step>(editAddress ? 'form' : 'choice');

  const [currentLocationSuggestion, setCurrentLocationSuggestion] = useState<LocationSuggestion | undefined>();
  const [isDetectingLocation, setIsDetectingLocation] = useState(false);
  const [locationDetectError, setLocationDetectError] = useState<string | undefined>();

  const [query, setQuery] = useState('');
  const [suggestions, setSuggestions] = useState<LocationSuggestion[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | undefined>();

  const [mapCenter, setMapCenter] = useState<{ latitude: number; longitude: number } | undefined>();
  const [isConfirmingMapLocation, setIsConfirmingMapLocation] = useState(false);
  const mapHtmlRef = useRef<string | undefined>(undefined);

  const [selectedLocation, setSelectedLocation] = useState<LocationSuggestion | undefined>(
    editAddress
      ? {
          displayName: editAddress.formattedAddress,
          latitude: editAddress.latitude ?? 0,
          longitude: editAddress.longitude ?? 0,
        }
      : undefined,
  );

  const [apartment, setApartment] = useState(editAddress?.apartment ?? '');
  const [towerBlock, setTowerBlock] = useState(editAddress?.towerBlock ?? '');
  const [houseNumber, setHouseNumber] = useState(editAddress?.houseNumber ?? '');
  const [floor, setFloor] = useState(editAddress?.floor ?? '');
  const [street, setStreet] = useState(editAddress?.street ?? '');
  const [city, setCity] = useState(editAddress?.city ?? '');
  const [addressState, setAddressState] = useState(editAddress?.state ?? '');
  const [landmark, setLandmark] = useState(editAddress?.landmark ?? '');
  const [contactNumber, setContactNumber] = useState(editAddress?.contactNumber ?? '');
  const [contactName, setContactName] = useState(editAddress?.contactName ?? '');
  const [errors, setErrors] = useState<FormErrors>({});
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | undefined>();
  const [isSuccessVisible, setIsSuccessVisible] = useState(false);

  useEffect(() => {
    if (editAddress || !user) {
      return;
    }

    let cancelled = false;
    const fallbackName = user.displayName ?? '';
    const fallbackNumber = user.phoneNumber ? stripIndianCountryCode(user.phoneNumber) : '';

    const prefillContact = async () => {
      try {
        const idToken = await user.getIdToken();
        const profile = await getMyProfile(idToken);
        if (cancelled) {
          return;
        }
        setContactName(prev => prev || profile.display_name || fallbackName);
        setContactNumber(
          prev => prev || (profile.phone_number ? stripIndianCountryCode(profile.phone_number) : fallbackNumber),
        );
      } catch {
        // Profile fetch failed -- still prefill from whatever Firebase Auth
        // already has, rather than leaving the contact fields empty.
        if (!cancelled) {
          setContactName(prev => prev || fallbackName);
          setContactNumber(prev => prev || fallbackNumber);
        }
      }
    };

    prefillContact();
    return () => {
      cancelled = true;
    };
  }, [editAddress, user]);

  const detectCurrentLocation = useCallback(async () => {
    setIsDetectingLocation(true);
    setLocationDetectError(undefined);
    try {
      const hasPermission = await requestLocationPermission();
      if (!hasPermission) {
        throw new Error('Location permission was denied. You can still search for an address instead.');
      }
      const position = await getCurrentPosition();
      try {
        const geocodeResult = await reverseGeocode(position.latitude, position.longitude);
        setCurrentLocationSuggestion({
          displayName: geocodeResult.displayName,
          latitude: position.latitude,
          longitude: position.longitude,
          street: geocodeResult.street,
          city: geocodeResult.city,
          state: geocodeResult.state,
        });
      } catch {
        // The address lookup service didn't respond -- don't block the user on
        // a third-party outage. Fall back to the raw coordinates; they can
        // still fill in street/city/state by hand on the next step.
        setCurrentLocationSuggestion({
          displayName: coordinateLabel(position.latitude, position.longitude),
          latitude: position.latitude,
          longitude: position.longitude,
        });
      }
    } catch (error) {
      setLocationDetectError((error as Error).message);
    } finally {
      setIsDetectingLocation(false);
    }
  }, []);

  useEffect(() => {
    if (step === 'choice' && !currentLocationSuggestion && !isDetectingLocation && !locationDetectError) {
      detectCurrentLocation();
    }
  }, [step, currentLocationSuggestion, isDetectingLocation, locationDetectError, detectCurrentLocation]);

  useEffect(() => {
    if (step !== 'search') {
      return;
    }
    const trimmed = query.trim();
    if (!trimmed) {
      setSuggestions([]);
      setSearchError(undefined);
      return;
    }

    const timer = setTimeout(async () => {
      setIsSearching(true);
      setSearchError(undefined);
      try {
        const results = await searchLocation(trimmed);
        setSuggestions(results);
      } catch (error) {
        setSearchError((error as Error).message);
      } finally {
        setIsSearching(false);
      }
    }, SEARCH_DEBOUNCE_MS);

    return () => clearTimeout(timer);
  }, [query, step]);

  const selectLocation = (suggestion: LocationSuggestion) => {
    setSelectedLocation(suggestion);
    setStreet(suggestion.street ?? '');
    setCity(suggestion.city ?? '');
    setAddressState(suggestion.state ?? '');
    setStep('form');
  };

  const handleUseCurrentLocationPress = () => {
    if (!currentLocationSuggestion) {
      return;
    }
    selectLocation(currentLocationSuggestion);
  };

  const handleGoToSearch = () => {
    setStep('search');
  };

  const handleGoToMap = () => {
    const center = currentLocationSuggestion ?? DEFAULT_MAP_CENTER;
    mapHtmlRef.current = buildLeafletHtml(center);
    setMapCenter({ latitude: center.latitude, longitude: center.longitude });
    setStep('map');
  };

  const handleMapMessage = (event: WebViewMessageEvent) => {
    try {
      const data = JSON.parse(event.nativeEvent.data) as { latitude: number; longitude: number };
      setMapCenter(data);
    } catch {
      // Ignore malformed messages from the map page.
    }
  };

  const handleConfirmMapLocation = async () => {
    if (!mapCenter || isConfirmingMapLocation) {
      return;
    }

    setIsConfirmingMapLocation(true);
    try {
      const geocodeResult = await reverseGeocode(mapCenter.latitude, mapCenter.longitude);
      selectLocation({
        displayName: geocodeResult.displayName,
        latitude: mapCenter.latitude,
        longitude: mapCenter.longitude,
        street: geocodeResult.street,
        city: geocodeResult.city,
        state: geocodeResult.state,
      });
    } catch {
      // The address lookup service didn't respond -- don't block the user on
      // a third-party outage. Fall back to the raw coordinates; they can
      // still fill in street/city/state by hand on the next step.
      selectLocation({
        displayName: coordinateLabel(mapCenter.latitude, mapCenter.longitude),
        latitude: mapCenter.latitude,
        longitude: mapCenter.longitude,
      });
    } finally {
      setIsConfirmingMapLocation(false);
    }
  };

  const handleSelectSuggestion = (suggestion: LocationSuggestion) => {
    selectLocation(suggestion);
  };

  const handleBackFromForm = () => {
    if (editAddress) {
      navigation.goBack();
      return;
    }
    setStep('choice');
  };

  const handleClearSelection = () => {
    setSelectedLocation(undefined);
    setStep('choice');
    setQuery('');
    setSuggestions([]);
  };

  const validate = (): boolean => {
    const nextErrors: FormErrors = {};

    if (!apartment.trim()) {
      nextErrors.apartment = 'Apartment/Society/Address in one line name is required.';
    }
    if (!houseNumber.trim()) {
      nextErrors.houseNumber = 'House/Plot No is required.';
    }
    if (!street.trim()) {
      nextErrors.street = 'Street, area, colony is required.';
    }
    if (!contactNumber.trim()) {
      nextErrors.contactNumber = 'Contact number is required.';
    }
    if (!contactName.trim()) {
      nextErrors.contactName = 'Contact name is required.';
    }

    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const [savedAddressId, setSavedAddressId] = useState<string | undefined>();

  const handleSaveAddressPress = async () => {
    if (!user || isSaving || !validate()) {
      return;
    }

    setIsSaving(true);
    setSaveError(undefined);
    try {
      const idToken = await withTimeout(
        user.getIdToken(),
        SAVE_TIMEOUT_MS,
        'Could not get your session token in time.',
      );
      const addressPayload = {
        formattedAddress: selectedLocation?.displayName ?? street.trim(),
        apartment: apartment.trim(),
        towerBlock: towerBlock.trim() || undefined,
        houseNumber: houseNumber.trim(),
        floor: floor.trim() || undefined,
        street: street.trim(),
        city: city.trim() || undefined,
        state: addressState.trim() || undefined,
        landmark: landmark.trim() || undefined,
        contactNumber: contactNumber.trim(),
        contactName: contactName.trim(),
        latitude: selectedLocation?.latitude,
        longitude: selectedLocation?.longitude,
      };
      const addresses = await withTimeout(
        editAddress
          ? updateAddress(idToken, editAddress.addressId, addressPayload)
          : saveAddress(idToken, addressPayload),
        SAVE_TIMEOUT_MS,
        'Saving your address is taking too long. Check your internet connection and try again.',
      );
      // The backend appends the new address to the end of the list, so the
      // last entry is the one we just created.
      setSavedAddressId(addresses[addresses.length - 1]?.addressId);
      setIsSuccessVisible(true);
    } catch (error) {
      setSaveError((error as Error).message);
    } finally {
      setIsSaving(false);
    }
  };

  const handleStartShoppingPress = () => {
    setIsSuccessVisible(false);
    if (isManageMode) {
      navigation.goBack();
      return;
    }
    if (savedAddressId) {
      navigation.navigate(ROUTES.WALLET, { checkoutAddressId: savedAddressId });
    } else {
      // Shouldn't normally happen -- fall back to Home rather than getting stuck.
      navigation.navigate(ROUTES.HOME);
    }
  };

  if (step === 'choice') {
    return (
      <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
        <View style={styles.plainHeader}>
          <Pressable onPress={() => navigation.goBack()} hitSlop={8} style={styles.backButton}>
            <Text style={styles.backIcon}>‹</Text>
          </Pressable>
        </View>

        <View style={styles.choiceContent}>
          <Text style={styles.choicePinIcon}>📍</Text>
          <Text style={styles.choiceTitle}>Do you want this order at your current location?</Text>

          <Pressable
            style={[styles.choiceButton, styles.choiceButtonPrimary]}
            onPress={handleUseCurrentLocationPress}
            disabled={!currentLocationSuggestion}
          >
            {isDetectingLocation ? (
              <View style={styles.choiceDetectingRow}>
                <ActivityIndicator size="small" color="#16a34a" />
                <Text style={styles.choiceButtonPrimaryText}>Detecting your location...</Text>
              </View>
            ) : (
              <>
                <Text style={styles.choiceButtonPrimaryText}>Yes, deliver at my current location</Text>
                {currentLocationSuggestion ? (
                  <Text style={styles.choiceButtonSubtext} numberOfLines={1}>
                    {currentLocationSuggestion.displayName}
                  </Text>
                ) : null}
              </>
            )}
          </Pressable>

          {locationDetectError ? <Text style={styles.choiceErrorText}>{locationDetectError}</Text> : null}

          <Pressable style={styles.choiceButton} onPress={handleGoToSearch}>
            <Text style={styles.choiceButtonText}>No, at some other location</Text>
          </Pressable>

          <Pressable style={styles.mapLink} onPress={handleGoToMap} hitSlop={8}>
            <Text style={styles.mapLinkText}>🗺️  Select location on map</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  if (step === 'map') {
    return (
      <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
        <View style={styles.mapHeader}>
          <Pressable onPress={() => setStep('choice')} hitSlop={8} style={styles.backButton}>
            <Text style={styles.backIcon}>‹</Text>
          </Pressable>
          <Text style={styles.mapHeaderTitle}>Select location</Text>
          <View style={styles.headerSpacer} />
        </View>

        <View style={styles.mapContainer}>
          <WebView
            originWhitelist={['*']}
            source={{ html: mapHtmlRef.current ?? buildLeafletHtml(DEFAULT_MAP_CENTER) }}
            onMessage={handleMapMessage}
            style={styles.webview}
          />
          <View pointerEvents="none" style={styles.mapPinOverlay}>
            <Text style={styles.mapPinIcon}>📍</Text>
          </View>
        </View>

        <View style={styles.mapFooter}>
          <Text style={styles.mapCoordsText}>
            {mapCenter
              ? `Selected: ${mapCenter.latitude.toFixed(5)}, ${mapCenter.longitude.toFixed(5)}`
              : 'Move the map to position the pin'}
          </Text>
          <AppButton
            title={isConfirmingMapLocation ? 'Locating...' : 'Confirm this location'}
            onPress={handleConfirmMapLocation}
            disabled={!mapCenter || isConfirmingMapLocation}
          />
        </View>
      </SafeAreaView>
    );
  }

  if (step === 'search') {
    return (
      <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
        <View style={styles.searchHeader}>
          <Pressable onPress={() => setStep('choice')} hitSlop={8} style={styles.backButton}>
            <Text style={styles.backIcon}>‹</Text>
          </Pressable>
          <View style={styles.searchBox}>
            <TextInput
              style={styles.searchInput}
              placeholder="Search location"
              placeholderTextColor="#9ca3af"
              value={query}
              onChangeText={setQuery}
              autoCapitalize="none"
              autoCorrect={false}
              returnKeyType="search"
              autoFocus
            />
            {query.length > 0 ? (
              <Pressable onPress={() => setQuery('')} hitSlop={8}>
                <Text style={styles.clearIcon}>✕</Text>
              </Pressable>
            ) : (
              <Text style={styles.searchIcon}>🔍</Text>
            )}
          </View>
        </View>

        <Pressable style={styles.mapRow} onPress={handleGoToMap}>
          <Text style={styles.mapRowText}>🗺️  Select location on map</Text>
        </Pressable>

        {isSearching ? (
          <ActivityIndicator style={styles.centerMessage} />
        ) : searchError ? (
          <Text style={[styles.message, styles.centerMessage]}>{searchError}</Text>
        ) : (
          <FlatList
            data={suggestions}
            keyExtractor={(item, index) => `${item.latitude}-${item.longitude}-${index}`}
            contentContainerStyle={styles.suggestionListContent}
            renderItem={({ item }) => (
              <Pressable style={styles.suggestionRow} onPress={() => handleSelectSuggestion(item)}>
                <Text style={styles.suggestionIcon}>📍</Text>
                <Text style={styles.suggestionText} numberOfLines={2}>
                  {item.displayName}
                </Text>
              </Pressable>
            )}
            ListEmptyComponent={
              query.trim().length > 0 ? (
                <Text style={[styles.message, styles.centerMessage]}>No locations found.</Text>
              ) : null
            }
          />
        )}
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.formScrollContent} keyboardShouldPersistTaps="handled">
          <View style={styles.formHeader}>
            <View style={styles.formHeaderTitleRow}>
              <Text style={styles.formHeaderIcon}>📍</Text>
              <Text style={styles.formHeaderTitle}>Delivery Address</Text>
            </View>
            <Pressable onPress={handleBackFromForm} hitSlop={8}>
              <Text style={styles.backLink}>{editAddress ? 'Cancel' : 'Back'}</Text>
            </Pressable>
          </View>

          <View style={styles.addressPreviewRow}>
            <Text style={styles.addressPreviewText} numberOfLines={3}>
              {selectedLocation?.displayName}
            </Text>
            <Pressable onPress={handleClearSelection} hitSlop={8}>
              <Text style={styles.clearLink}>✕ Clear</Text>
            </Pressable>
          </View>

          <AppTextInput
            label="Apartment/Society Name *"
            placeholder="e.g. HSRs Homes"
            value={apartment}
            onChangeText={text => {
              setApartment(text);
              if (errors.apartment) {
                setErrors(prev => ({ ...prev, apartment: undefined }));
              }
            }}
            error={errors.apartment}
          />

          <View style={styles.rowFields}>
            <View style={styles.rowField}>
              <AppTextInput
                label="Tower/Block No"
                placeholder="Optional"
                value={towerBlock}
                onChangeText={setTowerBlock}
              />
            </View>
            <View style={styles.rowField}>
              <AppTextInput
                label="House/Plot No *"
                placeholder="e.g. 7/12"
                value={houseNumber}
                onChangeText={text => {
                  setHouseNumber(text);
                  if (errors.houseNumber) {
                    setErrors(prev => ({ ...prev, houseNumber: undefined }));
                  }
                }}
                error={errors.houseNumber}
              />
            </View>
          </View>

          <AppTextInput label="Floor" placeholder="Optional" value={floor} onChangeText={setFloor} />

          <AppTextInput
            label="Street, Area, Colony *"
            placeholder="e.g. Main Road"
            value={street}
            onChangeText={text => {
              setStreet(text);
              if (errors.street) {
                setErrors(prev => ({ ...prev, street: undefined }));
              }
            }}
            error={errors.street}
          />

          <View style={styles.rowFields}>
            <View style={styles.rowField}>
              <AppTextInput label="City" placeholder="e.g. Bengaluru" value={city} onChangeText={setCity} />
            </View>
            <View style={styles.rowField}>
              <AppTextInput
                label="State"
                placeholder="e.g. Karnataka"
                value={addressState}
                onChangeText={setAddressState}
              />
            </View>
          </View>

          <AppTextInput
            label="Landmark"
            placeholder="Optional"
            value={landmark}
            onChangeText={setLandmark}
          />

          <AppTextInput
            label="Contact Number *"
            placeholder="10-digit mobile number"
            value={contactNumber}
            onChangeText={text => {
              setContactNumber(text);
              if (errors.contactNumber) {
                setErrors(prev => ({ ...prev, contactNumber: undefined }));
              }
            }}
            error={errors.contactNumber}
            keyboardType="phone-pad"
          />

          <AppTextInput
            label="Contact Name *"
            placeholder="Who should we contact?"
            value={contactName}
            onChangeText={text => {
              setContactName(text);
              if (errors.contactName) {
                setErrors(prev => ({ ...prev, contactName: undefined }));
              }
            }}
            error={errors.contactName}
          />

          {saveError ? <Text style={styles.saveErrorText}>{saveError}</Text> : null}

          <View style={styles.saveButtonRow}>
            <AppButton
              title={isSaving ? 'Saving...' : 'Save Address'}
              onPress={handleSaveAddressPress}
              disabled={isSaving}
            />
          </View>
        </ScrollView>
      </KeyboardAvoidingView>

      <Modal visible={isSuccessVisible} transparent animationType="fade">
        <View style={styles.successOverlay}>
          <View style={styles.successCard}>
            <Text style={styles.successIcon}>📍✅</Text>
            <Text style={styles.successTitle}>Success!</Text>
            <Text style={styles.successMessage}>
              {editAddress ? 'Your address has been updated successfully!' : 'You have added address Successfully!'}
            </Text>
            <View style={styles.successButtonRow}>
              <AppButton
                title={isManageMode ? 'Done' : 'Proceed to Payment'}
                onPress={handleStartShoppingPress}
              />
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  flex: {
    flex: 1,
  },
  plainHeader: {
    paddingHorizontal: 12,
    paddingTop: 12,
  },
  backButton: {
    width: 32,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  backIcon: {
    fontSize: 28,
    fontWeight: '700',
    color: '#111827',
  },
  headerSpacer: {
    width: 32,
  },
  choiceContent: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
  },
  choicePinIcon: {
    fontSize: 56,
    marginBottom: 16,
  },
  choiceTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: '#111827',
    textAlign: 'center',
    marginBottom: 28,
  },
  choiceButton: {
    width: '100%',
    borderWidth: 1,
    borderColor: '#d1d5db',
    borderRadius: 12,
    paddingVertical: 14,
    paddingHorizontal: 16,
    alignItems: 'center',
    marginBottom: 12,
  },
  choiceButtonPrimary: {
    borderColor: '#16a34a',
    backgroundColor: '#f0fdf4',
  },
  choiceButtonPrimaryText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#16a34a',
  },
  choiceButtonSubtext: {
    marginTop: 4,
    fontSize: 12,
    color: '#166534',
  },
  choiceDetectingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  choiceErrorText: {
    fontSize: 12,
    color: '#dc2626',
    textAlign: 'center',
    marginBottom: 12,
  },
  choiceButtonText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#111827',
  },
  mapLink: {
    marginTop: 8,
    paddingVertical: 8,
  },
  mapLinkText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#2563eb',
  },
  mapHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingTop: 12,
    paddingBottom: 12,
  },
  mapHeaderTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#111827',
  },
  mapContainer: {
    flex: 1,
  },
  webview: {
    flex: 1,
  },
  mapPinOverlay: {
    position: 'absolute',
    top: '50%',
    left: '50%',
    marginLeft: -14,
    marginTop: -28,
    alignItems: 'center',
  },
  mapPinIcon: {
    fontSize: 28,
  },
  mapFooter: {
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 16,
    borderTopWidth: 1,
    borderTopColor: '#e5e7eb',
    gap: 10,
  },
  mapCoordsText: {
    fontSize: 12,
    color: '#6b7280',
    textAlign: 'center',
  },
  mapRow: {
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#f3f4f6',
  },
  mapRowText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#2563eb',
  },
  searchHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingTop: 12,
    paddingBottom: 12,
    gap: 8,
  },
  searchBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#d1d5db',
    borderRadius: 12,
    paddingHorizontal: 12,
    gap: 8,
  },
  searchInput: {
    flex: 1,
    paddingVertical: 12,
    fontSize: 14,
    color: '#111827',
  },
  searchIcon: {
    fontSize: 15,
  },
  clearIcon: {
    fontSize: 14,
    color: '#6b7280',
  },
  centerMessage: {
    marginTop: 40,
  },
  message: {
    fontSize: 14,
    color: '#666',
    textAlign: 'center',
    paddingHorizontal: 24,
  },
  suggestionListContent: {
    paddingHorizontal: 20,
    paddingTop: 8,
  },
  suggestionRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#f3f4f6',
  },
  suggestionIcon: {
    fontSize: 15,
    marginTop: 2,
  },
  suggestionText: {
    flex: 1,
    fontSize: 14,
    color: '#111827',
  },
  formScrollContent: {
    paddingHorizontal: 24,
    paddingTop: 16,
    paddingBottom: 32,
  },
  formHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  formHeaderTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  formHeaderIcon: {
    fontSize: 16,
  },
  formHeaderTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#111827',
  },
  backLink: {
    fontSize: 14,
    fontWeight: '600',
    color: '#2563eb',
  },
  addressPreviewRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 12,
    paddingBottom: 16,
    marginBottom: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#e5e7eb',
  },
  addressPreviewText: {
    flex: 1,
    fontSize: 13,
    color: '#374151',
    lineHeight: 18,
  },
  clearLink: {
    fontSize: 13,
    fontWeight: '600',
    color: '#2563eb',
  },
  rowFields: {
    flexDirection: 'row',
    gap: 12,
  },
  rowField: {
    flex: 1,
  },
  saveErrorText: {
    fontSize: 13,
    color: '#dc2626',
    marginBottom: 12,
  },
  saveButtonRow: {
    marginTop: 8,
  },
  successOverlay: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.4)',
    paddingHorizontal: 32,
  },
  successCard: {
    width: '100%',
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 24,
    alignItems: 'center',
  },
  successIcon: {
    fontSize: 40,
    marginBottom: 12,
  },
  successTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#16a34a',
    marginBottom: 6,
  },
  successMessage: {
    fontSize: 14,
    color: '#374151',
    textAlign: 'center',
    marginBottom: 20,
  },
  successButtonRow: {
    width: '100%',
  },
});

export default AddressScreen;
