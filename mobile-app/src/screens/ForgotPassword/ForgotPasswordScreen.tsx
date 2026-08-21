import { useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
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
import { EmailNotRegisteredError } from '../../services/authService';
import { isValidEmail } from '../../utils/validation';

function ForgotPasswordScreen({ navigation }: RootScreenProps<'ForgotPassword'>) {
  const { resetPassword } = useAuth();
  const [email, setEmail] = useState('');
  const [error, setError] = useState<string | undefined>(undefined);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const validate = (): boolean => {
    if (!email.trim()) {
      setError('Email is required.');
      return false;
    }
    if (!isValidEmail(email)) {
      setError('Enter a valid email address.');
      return false;
    }
    setError(undefined);
    return true;
  };

  const handleSendPress = async () => {
    if (!validate() || isSubmitting) {
      return;
    }

    setIsSubmitting(true);
    try {
      await resetPassword(email);
      Alert.alert(
        'Check your email',
        `We've sent a password reset link to ${email.trim()}. Open it to set a new password, then come back and log in.`,
        [{ text: 'OK', onPress: () => navigation.goBack() }],
      );
    } catch (err) {
      if (err instanceof EmailNotRegisteredError) {
        Alert.alert('Please register now!', "We couldn't find an account with that email.", [
          { text: 'Sign Up', onPress: () => navigation.navigate(ROUTES.SIGN_UP) },
        ]);
        return;
      }
      Alert.alert('Could not send reset email', (err as Error).message);
    } finally {
      setIsSubmitting(false);
    }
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
          <Text style={styles.title}>Reset your password</Text>
          <Text style={styles.subtitle}>
            Enter the email on your account and we'll send you a link to
            reset your password.
          </Text>

          <AppTextInput
            label="Email"
            placeholder="you@example.com"
            value={email}
            onChangeText={text => {
              setEmail(text);
              if (error) {
                setError(undefined);
              }
            }}
            error={error}
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
            returnKeyType="done"
            editable={!isSubmitting}
          />

          <AppButton
            title={isSubmitting ? 'Sending...' : 'Send reset link'}
            onPress={handleSendPress}
            disabled={isSubmitting}
          />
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
});

export default ForgotPasswordScreen;
