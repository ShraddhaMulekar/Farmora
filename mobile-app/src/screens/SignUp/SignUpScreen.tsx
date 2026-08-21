import { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import AppButton from '../../components/AppButton';
import AppTextInput from '../../components/AppTextInput';
import { useAuth } from '../../hooks/useAuth';
import { ROUTES } from '../../navigation/routes';
import type { RootScreenProps } from '../../navigation/types';
import { syncUserProfile } from '../../services/userService';
import {
  isValidEmail,
  isValidIndianPhoneNumber,
  isValidPassword,
  MIN_PASSWORD_LENGTH,
  toE164IndianPhoneNumber,
} from '../../utils/validation';

const OTP_LENGTH = 6;

type FormErrors = {
  fullName?: string;
  email?: string;
  mobileNumber?: string;
  otpCode?: string;
  password?: string;
  confirmPassword?: string;
};

function SignUpScreen({ navigation }: RootScreenProps<'SignUp'>) {
  const { sendPhoneOtp, confirmPhoneOtp, linkEmailPassword, updateDisplayName } = useAuth();
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [mobileNumber, setMobileNumber] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [isPasswordVisible, setIsPasswordVisible] = useState(false);
  const [errors, setErrors] = useState<FormErrors>({});

  const [isSendingOtp, setIsSendingOtp] = useState(false);
  const [isOtpSent, setIsOtpSent] = useState(false);
  const [isVerifyingOtp, setIsVerifyingOtp] = useState(false);
  const [isMobileVerified, setIsMobileVerified] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleMobileNumberChange = (text: string) => {
    setMobileNumber(text);
    if (errors.mobileNumber) {
      setErrors(prev => ({ ...prev, mobileNumber: undefined }));
    }
    // The number changed after an OTP was already sent/verified for a
    // previous value -- start the verification over for the new number.
    if (isOtpSent || isMobileVerified) {
      setIsOtpSent(false);
      setIsMobileVerified(false);
      setOtpCode('');
    }
  };

  const handleSendOtpPress = async () => {
    if (isSendingOtp) {
      return;
    }
    if (!mobileNumber.trim()) {
      setErrors(prev => ({ ...prev, mobileNumber: 'Mobile number is required.' }));
      return;
    }
    if (!isValidIndianPhoneNumber(mobileNumber)) {
      setErrors(prev => ({ ...prev, mobileNumber: 'Enter a valid 10-digit Indian mobile number.' }));
      return;
    }

    setIsSendingOtp(true);
    try {
      await sendPhoneOtp(toE164IndianPhoneNumber(mobileNumber));
      setIsOtpSent(true);
    } catch (error) {
      setErrors(prev => ({ ...prev, mobileNumber: (error as Error).message }));
    } finally {
      setIsSendingOtp(false);
    }
  };

  const handleOtpCodeChange = (text: string) => {
    setOtpCode(text.replace(/\D/g, '').slice(0, OTP_LENGTH));
    if (errors.otpCode) {
      setErrors(prev => ({ ...prev, otpCode: undefined }));
    }
  };

  const handleVerifyOtpPress = async () => {
    if (isVerifyingOtp || otpCode.length !== OTP_LENGTH) {
      return;
    }

    setIsVerifyingOtp(true);
    try {
      await confirmPhoneOtp(otpCode);
      setIsMobileVerified(true);
    } catch (error) {
      setErrors(prev => ({ ...prev, otpCode: (error as Error).message }));
    } finally {
      setIsVerifyingOtp(false);
    }
  };

  const validateFinalStep = (): boolean => {
    const nextErrors: FormErrors = {};

    if (!fullName.trim()) {
      nextErrors.fullName = 'Full name is required.';
    }
    if (!email.trim()) {
      nextErrors.email = 'Email is required.';
    } else if (!isValidEmail(email)) {
      nextErrors.email = 'Enter a valid email address.';
    }
    if (!password) {
      nextErrors.password = 'Password is required.';
    } else if (!isValidPassword(password)) {
      nextErrors.password = `Password must be at least ${MIN_PASSWORD_LENGTH} characters.`;
    }
    if (password !== confirmPassword) {
      nextErrors.confirmPassword = 'Passwords do not match.';
    }

    setErrors(prev => ({ ...prev, ...nextErrors }));
    return Object.keys(nextErrors).length === 0;
  };

  const handleSignUpPress = async () => {
    if (!isMobileVerified || !validateFinalStep() || isSubmitting) {
      return;
    }

    setIsSubmitting(true);
    try {
      const user = await linkEmailPassword(email, password);
      await updateDisplayName(fullName);

      const idToken = await user.getIdToken(true);
      await syncUserProfile(idToken, { display_name: fullName.trim() });

      Alert.alert('Welcome!', 'Your account has been created successfully.', [
        { text: 'Continue', onPress: () => navigation.replace(ROUTES.HOME) },
      ]);
    } catch (error) {
      Alert.alert('Sign up failed', (error as Error).message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleLoginInsteadPress = () => {
    navigation.goBack();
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
          <Text style={styles.title}>Create your account</Text>
          <Text style={styles.subtitle}>Sign up to get started with 85 East.</Text>

          <AppTextInput
            label="Full Name"
            placeholder="Your full name"
            value={fullName}
            onChangeText={text => {
              setFullName(text);
              if (errors.fullName) {
                setErrors(prev => ({ ...prev, fullName: undefined }));
              }
            }}
            error={errors.fullName}
            returnKeyType="next"
          />

          <AppTextInput
            label="Email"
            placeholder="you@example.com"
            value={email}
            onChangeText={text => {
              setEmail(text);
              if (errors.email) {
                setErrors(prev => ({ ...prev, email: undefined }));
              }
            }}
            error={errors.email}
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
            returnKeyType="next"
          />

          <AppTextInput
            label="Mobile Number"
            placeholder="+91 98765 43210"
            value={mobileNumber}
            onChangeText={handleMobileNumberChange}
            error={errors.mobileNumber}
            keyboardType="phone-pad"
            returnKeyType="done"
            editable={!isMobileVerified}
            rightAccessory={
              isMobileVerified ? (
                <Text style={styles.verifiedText}>✓ Verified</Text>
              ) : (
                <Pressable onPress={handleSendOtpPress} hitSlop={8} disabled={isSendingOtp}>
                  {isSendingOtp ? (
                    <ActivityIndicator size="small" color="#2563eb" />
                  ) : (
                    <Text style={styles.actionText}>{isOtpSent ? 'Resend OTP' : 'Send OTP'}</Text>
                  )}
                </Pressable>
              )
            }
          />

          {isOtpSent && !isMobileVerified ? (
            <AppTextInput
              label="Enter OTP"
              placeholder="123456"
              value={otpCode}
              onChangeText={handleOtpCodeChange}
              error={errors.otpCode}
              keyboardType="number-pad"
              returnKeyType="done"
              autoComplete="sms-otp"
              textContentType="oneTimeCode"
              rightAccessory={
                otpCode.length > 0 ? (
                  <Pressable onPress={handleVerifyOtpPress} hitSlop={8} disabled={isVerifyingOtp}>
                    {isVerifyingOtp ? (
                      <ActivityIndicator size="small" color="#2563eb" />
                    ) : (
                      <Text style={styles.actionText}>Verify</Text>
                    )}
                  </Pressable>
                ) : undefined
              }
            />
          ) : null}

          {isMobileVerified ? (
            <>
              <AppTextInput
                label="Password"
                placeholder={`At least ${MIN_PASSWORD_LENGTH} characters`}
                value={password}
                onChangeText={text => {
                  setPassword(text);
                  if (errors.password) {
                    setErrors(prev => ({ ...prev, password: undefined }));
                  }
                }}
                error={errors.password}
                secureTextEntry={!isPasswordVisible}
                autoCapitalize="none"
                autoCorrect={false}
                returnKeyType="next"
                editable={!isSubmitting}
                rightAccessory={
                  <Pressable onPress={() => setIsPasswordVisible(prev => !prev)} hitSlop={8}>
                    <Text style={styles.toggleText}>
                      {isPasswordVisible ? 'Hide' : 'Show'}
                    </Text>
                  </Pressable>
                }
              />

              <AppTextInput
                label="Confirm password"
                placeholder="Re-enter your password"
                value={confirmPassword}
                onChangeText={text => {
                  setConfirmPassword(text);
                  if (errors.confirmPassword) {
                    setErrors(prev => ({ ...prev, confirmPassword: undefined }));
                  }
                }}
                error={errors.confirmPassword}
                secureTextEntry={!isPasswordVisible}
                autoCapitalize="none"
                autoCorrect={false}
                returnKeyType="done"
                editable={!isSubmitting}
              />

              <AppButton
                title={isSubmitting ? 'Creating account...' : 'Sign up'}
                onPress={handleSignUpPress}
                disabled={isSubmitting}
              />
            </>
          ) : null}

          <View style={styles.loginRow}>
            <Text style={styles.loginPrompt}>Already have an account? </Text>
            <Pressable onPress={handleLoginInsteadPress} hitSlop={8} disabled={isSubmitting}>
              <Text style={styles.loginLink}>Log in</Text>
            </Pressable>
          </View>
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
  toggleText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#111827',
    paddingLeft: 8,
  },
  actionText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#2563eb',
    paddingLeft: 8,
  },
  verifiedText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#16a34a',
    paddingLeft: 8,
  },
  loginRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    marginTop: 20,
  },
  loginPrompt: {
    fontSize: 14,
    color: '#666',
  },
  loginLink: {
    fontSize: 14,
    fontWeight: '600',
    color: '#111827',
  },
});

export default SignUpScreen;
