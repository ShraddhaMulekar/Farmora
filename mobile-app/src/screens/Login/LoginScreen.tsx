import { useState } from 'react';
import {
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
import { isValidEmail } from '../../utils/validation';

type FormErrors = {
  email?: string;
  password?: string;
};

function LoginScreen({ navigation }: RootScreenProps<'Login'>) {
  const { signIn, signInWithGoogle } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isPasswordVisible, setIsPasswordVisible] = useState(false);
  const [errors, setErrors] = useState<FormErrors>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isGoogleSigningIn, setIsGoogleSigningIn] = useState(false);
  const isBusy = isSubmitting || isGoogleSigningIn;

  const validate = (): boolean => {
    const nextErrors: FormErrors = {};

    if (!email.trim()) {
      nextErrors.email = 'Email is required.';
    } else if (!isValidEmail(email)) {
      nextErrors.email = 'Enter a valid email address.';
    }

    if (!password) {
      nextErrors.password = 'Password is required.';
    }

    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const handleLoginPress = async () => {
    if (!validate() || isBusy) {
      return;
    }

    setIsSubmitting(true);
    try {
      const user = await signIn(email, password);
      Alert.alert('Welcome!', `You've successfully logged in as ${user.email}.`, [
        { text: 'Continue', onPress: () => navigation.replace(ROUTES.HOME) },
      ]);
    } catch (error) {
      Alert.alert('Login failed', (error as Error).message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleGooglePress = async () => {
    if (isBusy) {
      return;
    }

    setIsGoogleSigningIn(true);
    try {
      const user = await signInWithGoogle();
      if (!user) {
        return;
      }

      const idToken = await user.getIdToken();
      syncUserProfile(idToken).catch(() => {});

      if (!user.phoneNumber) {
        navigation.navigate(ROUTES.PHONE_NUMBER, { mode: 'link' });
        return;
      }

      Alert.alert('Welcome!', `You've successfully signed in as ${user.email}.`, [
        { text: 'Continue', onPress: () => navigation.replace(ROUTES.HOME) },
      ]);
    } catch (error) {
      Alert.alert('Sign-in failed', (error as Error).message);
    } finally {
      setIsGoogleSigningIn(false);
    }
  };

  const handleForgotPasswordPress = () => {
    navigation.navigate(ROUTES.FORGOT_PASSWORD);
  };

  const handleSignUpPress = () => {
    navigation.navigate(ROUTES.SIGN_UP);
  };

  const handlePhonePress = () => {
    navigation.navigate(ROUTES.PHONE_NUMBER);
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
          <Text style={styles.title}>Welcome back</Text>
          <Text style={styles.subtitle}>Log in to continue to 85 East.</Text>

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
            editable={!isBusy}
          />

          <AppTextInput
            label="Password"
            placeholder="Your password"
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
            returnKeyType="done"
            editable={!isBusy}
            rightAccessory={
              <Pressable onPress={() => setIsPasswordVisible(prev => !prev)} hitSlop={8}>
                <Text style={styles.toggleText}>
                  {isPasswordVisible ? 'Hide' : 'Show'}
                </Text>
              </Pressable>
            }
          />

          <View style={styles.forgotPasswordRow}>
            <AppButton
              title="Forgot password?"
              variant="text"
              onPress={handleForgotPasswordPress}
              disabled={isBusy}
            />
          </View>

          <AppButton
            title={isSubmitting ? 'Logging in...' : 'Login'}
            onPress={handleLoginPress}
            disabled={isBusy}
          />

          <View style={styles.dividerRow}>
            <View style={styles.dividerLine} />
            <Text style={styles.dividerText}>OR</Text>
            <View style={styles.dividerLine} />
          </View>

          <AppButton
            title={isGoogleSigningIn ? 'Signing in...' : 'Continue with Google'}
            variant="outline"
            onPress={handleGooglePress}
            disabled={isBusy}
          />

          <View style={styles.phoneButtonRow}>
            <AppButton
              title="Continue with Phone"
              variant="outline"
              onPress={handlePhonePress}
              disabled={isBusy}
            />
          </View>

          <View style={styles.signUpRow}>
            <Text style={styles.signUpPrompt}>Don't have an account? </Text>
            <Pressable onPress={handleSignUpPress} hitSlop={8} disabled={isBusy}>
              <Text style={styles.signUpLink}>Sign up</Text>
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
  forgotPasswordRow: {
    alignItems: 'flex-end',
    marginBottom: 8,
  },
  dividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginVertical: 20,
  },
  dividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: '#e5e7eb',
  },
  dividerText: {
    marginHorizontal: 12,
    fontSize: 12,
    fontWeight: '600',
    color: '#9ca3af',
  },
  phoneButtonRow: {
    marginTop: 12,
  },
  signUpRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    marginTop: 20,
  },
  signUpPrompt: {
    fontSize: 14,
    color: '#666',
  },
  signUpLink: {
    fontSize: 14,
    fontWeight: '600',
    color: '#111827',
  },
});

export default LoginScreen;
