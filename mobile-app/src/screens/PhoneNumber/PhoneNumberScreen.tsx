import { useState } from 'react';
import {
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
import { isValidIndianPhoneNumber, toE164IndianPhoneNumber } from '../../utils/validation';

function PhoneNumberScreen({ navigation, route }: RootScreenProps<'PhoneNumber'>) {
  const { sendPhoneOtp } = useAuth();
  const isLinkMode = route.params?.mode === 'link';
  const [phoneNumber, setPhoneNumber] = useState('');
  const [error, setError] = useState<string | undefined>();
  const [isSending, setIsSending] = useState(false);

  const handleSendOtpPress = async () => {
    if (isSending) {
      return;
    }
    if (!phoneNumber.trim()) {
      setError('Phone number is required.');
      return;
    }
    if (!isValidIndianPhoneNumber(phoneNumber)) {
      setError('Enter a valid 10-digit Indian mobile number.');
      return;
    }

    const normalizedNumber = toE164IndianPhoneNumber(phoneNumber);
    setIsSending(true);
    try {
      await sendPhoneOtp(normalizedNumber);
      navigation.navigate(ROUTES.OTP_VERIFICATION, {
        phoneNumber: normalizedNumber,
        mode: isLinkMode ? 'link' : undefined,
      });
    } catch (sendError) {
      setError((sendError as Error).message);
    } finally {
      setIsSending(false);
    }
  };

  const handleSkipPress = () => {
    navigation.replace(ROUTES.HOME);
  };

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
          <Text style={styles.title}>{isLinkMode ? 'Verify your mobile number' : 'Sign in with phone'}</Text>
          <Text style={styles.subtitle}>
            {isLinkMode
              ? "We'll send a one-time code to verify your number for your account."
              : "We'll send a one-time code to verify your number."}
          </Text>

          <AppTextInput
            label="Phone number"
            placeholder="+91 98765 43210"
            value={phoneNumber}
            onChangeText={text => {
              setPhoneNumber(text);
              if (error) {
                setError(undefined);
              }
            }}
            error={error}
            keyboardType="phone-pad"
            returnKeyType="done"
            editable={!isSending}
          />

          <AppButton
            title={isSending ? 'Sending...' : 'Send OTP'}
            onPress={handleSendOtpPress}
            disabled={isSending}
          />

          <Pressable
            onPress={isLinkMode ? handleSkipPress : () => navigation.goBack()}
            hitSlop={8}
            style={styles.backRow}
          >
            <Text style={styles.backLink}>{isLinkMode ? 'Skip for now' : 'Back to Login'}</Text>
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

export default PhoneNumberScreen;
