import { useEffect, useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import AppButton from '../../components/AppButton';
import AppTextInput from '../../components/AppTextInput';
import { useAuth } from '../../hooks/useAuth';
import { ROUTES } from '../../navigation/routes';
import type { RootScreenProps } from '../../navigation/types';
import type { AuthUser } from '../../services/authService';
import { syncUserProfile } from '../../services/userService';
import { isValidEmail } from '../../utils/validation';

const OTP_LENGTH = 6;
const RESEND_COOLDOWN_SECONDS = 30;

type Step = 'code' | 'profile';

type ProfileErrors = {
  fullName?: string;
  email?: string;
};

function OtpVerificationScreen({ route, navigation }: RootScreenProps<'OtpVerification'>) {
  const { phoneNumber, mode } = route.params;
  const isLinkMode = mode === 'link';
  const { confirmPhoneOtp, linkPendingPhoneCredential, updateDisplayName, sendPhoneOtp } = useAuth();
  const [step, setStep] = useState<Step>('code');
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | undefined>();
  const [isVerifying, setIsVerifying] = useState(false);
  const [pendingUser, setPendingUser] = useState<AuthUser | undefined>();
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [profileErrors, setProfileErrors] = useState<ProfileErrors>({});
  const [isSavingProfile, setIsSavingProfile] = useState(false);
  const [isResending, setIsResending] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);

  useEffect(() => {
    if (resendCooldown <= 0) {
      return;
    }
    const timer = setInterval(() => {
      setResendCooldown(prev => Math.max(0, prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [resendCooldown]);

  const handleChangeCode = (text: string) => {
    setCode(text.replace(/\D/g, '').slice(0, OTP_LENGTH));
    if (error) {
      setError(undefined);
    }
  };

  const handleResendPress = async () => {
    if (isResending || resendCooldown > 0) {
      return;
    }
    setIsResending(true);
    try {
      await sendPhoneOtp(phoneNumber);
      setCode('');
      setError(undefined);
      setResendCooldown(RESEND_COOLDOWN_SECONDS);
    } catch (resendError) {
      setError((resendError as Error).message);
    } finally {
      setIsResending(false);
    }
  };

  const handleVerifyPress = async () => {
    if (isVerifying) {
      return;
    }
    if (code.length !== OTP_LENGTH) {
      setError(`Enter the ${OTP_LENGTH}-digit code.`);
      return;
    }

    setIsVerifying(true);
    try {
      if (isLinkMode) {
        const user = await linkPendingPhoneCredential(code);
        const idToken = await user.getIdToken(true);
        syncUserProfile(idToken, { display_name: user.displayName ?? undefined }).catch(() => {});
        Alert.alert('Verified!', 'Your mobile number has been verified.', [
          { text: 'Continue', onPress: () => navigation.replace(ROUTES.HOME) },
        ]);
        return;
      }

      const { user, isNewUser } = await confirmPhoneOtp(code);

      if (isNewUser) {
        setPendingUser(user);
        setStep('profile');
        return;
      }

      const idToken = await user.getIdToken();
      syncUserProfile(idToken).catch(() => {});
      Alert.alert('Welcome!', `You've successfully signed in with ${phoneNumber}.`, [
        { text: 'Continue', onPress: () => navigation.replace(ROUTES.HOME) },
      ]);
    } catch (verifyError) {
      setError((verifyError as Error).message);
    } finally {
      setIsVerifying(false);
    }
  };

  const validateProfile = (): boolean => {
    const nextErrors: ProfileErrors = {};
    if (!fullName.trim()) {
      nextErrors.fullName = 'Full name is required.';
    }
    if (!email.trim()) {
      nextErrors.email = 'Email is required.';
    } else if (!isValidEmail(email)) {
      nextErrors.email = 'Enter a valid email address.';
    }
    setProfileErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const handleCompleteProfilePress = async () => {
    if (!pendingUser || isSavingProfile || !validateProfile()) {
      return;
    }

    setIsSavingProfile(true);
    try {
      await updateDisplayName(fullName);
      const idToken = await pendingUser.getIdToken();
      syncUserProfile(idToken, { display_name: fullName.trim(), email: email.trim() }).catch(() => {});
      Alert.alert('Welcome!', `You've successfully signed in with ${phoneNumber}.`, [
        { text: 'Continue', onPress: () => navigation.replace(ROUTES.HOME) },
      ]);
    } catch (profileError) {
      Alert.alert('Could not save your details', (profileError as Error).message);
    } finally {
      setIsSavingProfile(false);
    }
  };

  if (step === 'profile') {
    return (
      <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
        <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
            <Text style={styles.title}>Complete your profile</Text>
            <Text style={styles.subtitle}>Just a couple more details to finish setting up your account.</Text>

            <AppTextInput
              label="Full Name"
              placeholder="Your full name"
              value={fullName}
              onChangeText={text => {
                setFullName(text);
                if (profileErrors.fullName) {
                  setProfileErrors(prev => ({ ...prev, fullName: undefined }));
                }
              }}
              error={profileErrors.fullName}
              returnKeyType="next"
              editable={!isSavingProfile}
            />

            <AppTextInput
              label="Email"
              placeholder="you@example.com"
              value={email}
              onChangeText={text => {
                setEmail(text);
                if (profileErrors.email) {
                  setProfileErrors(prev => ({ ...prev, email: undefined }));
                }
              }}
              error={profileErrors.email}
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
              returnKeyType="done"
              editable={!isSavingProfile}
            />

            <AppButton
              title={isSavingProfile ? 'Saving...' : 'Finish'}
              onPress={handleCompleteProfilePress}
              disabled={isSavingProfile}
            />
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
        >
          <Text style={styles.title}>Enter verification code</Text>
          <Text style={styles.subtitle}>
            Enter the {OTP_LENGTH}-digit code sent to {phoneNumber}.
          </Text>

          <AppTextInput
            label="Verification code"
            placeholder="123456"
            value={code}
            onChangeText={handleChangeCode}
            error={error}
            keyboardType="number-pad"
            returnKeyType="done"
            editable={!isVerifying}
            autoComplete="sms-otp"
            textContentType="oneTimeCode"
          />

          <AppButton
            title={isVerifying ? 'Verifying...' : 'Verify'}
            onPress={handleVerifyPress}
            disabled={isVerifying}
          />

          <AppButton
            title={
              isResending
                ? 'Sending...'
                : resendCooldown > 0
                  ? `Resend code (${resendCooldown}s)`
                  : 'Resend code'
            }
            onPress={handleResendPress}
            disabled={isResending || resendCooldown > 0}
            variant="text"
          />

          <Pressable
            onPress={() => navigation.goBack()}
            hitSlop={8}
            style={styles.backRow}
          >
            <Text style={styles.backLink}>Change phone number</Text>
          </Pressable>
        </ScrollView>
      </KeyboardAvoidingView>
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
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  title: {
    fontSize: 28,
    fontWeight: '700',
    color: '#111827',
    marginBottom: 8,
  },
  subtitle: {
    fontSize: 15,
    color: '#666',
    marginBottom: 32,
  },
  backRow: {
    alignItems: 'center',
    marginTop: 20,
  },
  backLink: {
    fontSize: 14,
    fontWeight: '600',
    color: '#111827',
  },
});

export default OtpVerificationScreen;
