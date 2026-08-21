import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  KeyboardAvoidingView,
  Linking,
  Platform,
  PermissionsAndroid,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { launchCamera, launchImageLibrary } from 'react-native-image-picker';
import type { ImagePickerResponse } from 'react-native-image-picker';
import { SafeAreaView } from 'react-native-safe-area-context';
import AppButton from '../../components/AppButton';
import AppTextInput from '../../components/AppTextInput';
import { stripIndianCountryCode } from '../../utils/validation';
import { useAuth } from '../../hooks/useAuth';
import type { RootScreenProps } from '../../navigation/types';
import { getMyProfile, updateMyProfile } from '../../services/userService';
import { withTimeout } from '../../utils/withTimeout';

const LOAD_TIMEOUT_MS = 15000;
const SAVE_TIMEOUT_MS = 15000;

const AVATAR_PICKER_OPTIONS = {
  mediaType: 'photo' as const,
  maxWidth: 400,
  maxHeight: 400,
  quality: 0.7 as const,
  includeBase64: true,
};

async function requestCameraPermission(): Promise<boolean> {
  if (Platform.OS !== 'android') {
    return true;
  }

  const alreadyGranted = await PermissionsAndroid.check(PermissionsAndroid.PERMISSIONS.CAMERA);
  if (alreadyGranted) {
    return true;
  }

  const result = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.CAMERA, {
    title: 'Camera permission',
    message: '85 East needs camera access to take your profile photo.',
    buttonPositive: 'Allow',
    buttonNegative: 'Deny',
  });

  if (result === PermissionsAndroid.RESULTS.NEVER_ASK_AGAIN) {
    Alert.alert(
      'Camera permission needed',
      'Camera access is turned off for this app. Enable it in Settings to take a profile photo.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Open Settings', onPress: () => Linking.openSettings() },
      ],
    );
    return false;
  }

  return result === PermissionsAndroid.RESULTS.GRANTED;
}

const PICKER_ERROR_MESSAGES: Partial<Record<string, string>> = {
  camera_unavailable: 'No camera is available on this device.',
  permission: 'Camera permission was denied.',
};

function EditProfileScreen({ navigation }: RootScreenProps<'EditProfile'>) {
  const { user } = useAuth();
  const [displayName, setDisplayName] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [email, setEmail] = useState('');
  const [photoBase64, setPhotoBase64] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | undefined>();

  useEffect(() => {
    const loadProfile = async () => {
      if (!user) {
        return;
      }
      try {
        const idToken = await withTimeout(
          user.getIdToken(),
          LOAD_TIMEOUT_MS,
          'Could not get your session token in time.',
        );
        const profile = await getMyProfile(idToken);
        setDisplayName(profile.display_name ?? user.displayName ?? '');
        setPhoneNumber(
          profile.phone_number ?? (user.phoneNumber ? stripIndianCountryCode(user.phoneNumber) : ''),
        );
        setEmail(profile.email ?? user.email ?? '');
        setPhotoBase64(profile.photo_base64 ?? null);
      } catch {
        // No profile yet, or a transient load error -- fall back to whatever
        // sign-up already captured, rather than blocking this screen entirely.
        setDisplayName(user.displayName ?? '');
        setPhoneNumber(user.phoneNumber ? stripIndianCountryCode(user.phoneNumber) : '');
        setEmail(user.email ?? '');
      } finally {
        setIsLoading(false);
      }
    };

    loadProfile();
  }, [user]);

  const handlePickerResponse = (response: ImagePickerResponse) => {
    if (response.didCancel) {
      return;
    }
    if (response.errorMessage || response.errorCode) {
      const friendlyMessage =
        (response.errorCode && PICKER_ERROR_MESSAGES[response.errorCode]) ||
        response.errorMessage ||
        'Could not get a photo. Please try again.';
      Alert.alert('Could not update photo', friendlyMessage);
      return;
    }
    const base64 = response.assets?.[0]?.base64;
    if (base64) {
      setPhotoBase64(base64);
    }
  };

  const handleTakePhotoPress = async () => {
    const hasPermission = await requestCameraPermission();
    if (!hasPermission) {
      return;
    }
    launchCamera(AVATAR_PICKER_OPTIONS, handlePickerResponse);
  };

  const handleChangePhotoPress = () => {
    Alert.alert('Change Profile Photo', undefined, [
      { text: 'Take Photo', onPress: handleTakePhotoPress },
      {
        text: 'Choose from Library',
        onPress: () => launchImageLibrary(AVATAR_PICKER_OPTIONS, handlePickerResponse),
      },
      { text: 'Cancel', style: 'cancel' },
    ]);
  };

  const handleSavePress = async () => {
    if (!user || isSaving) {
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
      // Mobile number and email are the verified Firebase identity for this
      // account and aren't editable from this screen, so they're excluded
      // from the update payload.
      await withTimeout(
        updateMyProfile(idToken, {
          display_name: displayName.trim() || undefined,
          photo_base64: photoBase64 ?? undefined,
        }),
        SAVE_TIMEOUT_MS,
        'Saving your profile is taking too long. Check your internet connection and try again.',
      );
      navigation.goBack();
    } catch (error) {
      setSaveError((error as Error).message);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <View style={styles.header}>
        <Pressable onPress={() => navigation.goBack()} hitSlop={8} style={styles.headerIconButton}>
          <Text style={styles.backIcon}>‹</Text>
        </Pressable>
        <Text style={styles.title}>Edit Profile</Text>
        <View style={styles.headerIconButton} />
      </View>

      {isLoading ? (
        <ActivityIndicator style={styles.centerMessage} />
      ) : (
        <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
            <View style={styles.avatarRow}>
              <Pressable onPress={handleChangePhotoPress} style={styles.avatarCircle}>
                {photoBase64 ? (
                  <Image
                    source={{ uri: `data:image/jpeg;base64,${photoBase64}` }}
                    style={styles.avatarImage}
                  />
                ) : (
                  <Text style={styles.avatarPlaceholder}>👤</Text>
                )}
              </Pressable>
              <Pressable onPress={handleChangePhotoPress} hitSlop={8}>
                <Text style={styles.changePhotoLink}>Change Photo</Text>
              </Pressable>
            </View>

            <AppTextInput
              label="Name"
              placeholder="Your name"
              value={displayName}
              onChangeText={setDisplayName}
            />
            <AppTextInput
              label="Mobile Number"
              placeholder="10-digit mobile number"
              value={phoneNumber}
              editable={false}
              style={styles.lockedInput}
              keyboardType="phone-pad"
            />
            <AppTextInput
              label="Email"
              placeholder="you@example.com"
              value={email}
              editable={false}
              style={styles.lockedInput}
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
            />

            {saveError ? <Text style={styles.saveErrorText}>{saveError}</Text> : null}

            <View style={styles.saveButtonRow}>
              <AppButton
                title={isSaving ? 'Saving...' : 'Save'}
                onPress={handleSavePress}
                disabled={isSaving}
              />
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      )}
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
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingTop: 12,
    paddingBottom: 12,
  },
  headerIconButton: {
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  backIcon: {
    fontSize: 26,
    fontWeight: '700',
    color: '#111827',
  },
  title: {
    fontSize: 17,
    fontWeight: '700',
    color: '#111827',
  },
  centerMessage: {
    marginTop: 40,
  },
  content: {
    paddingHorizontal: 24,
    paddingTop: 16,
    paddingBottom: 32,
  },
  avatarRow: {
    alignItems: 'center',
    marginBottom: 24,
  },
  avatarCircle: {
    width: 84,
    height: 84,
    borderRadius: 42,
    backgroundColor: '#eff6ff',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    marginBottom: 8,
  },
  avatarImage: {
    width: '100%',
    height: '100%',
  },
  avatarPlaceholder: {
    fontSize: 36,
  },
  changePhotoLink: {
    fontSize: 13,
    fontWeight: '600',
    color: '#2563eb',
  },
  lockedInput: {
    color: '#6b7280',
  },
  saveErrorText: {
    fontSize: 13,
    color: '#dc2626',
    marginBottom: 12,
  },
  saveButtonRow: {
    marginTop: 8,
  },
});

export default EditProfileScreen;
