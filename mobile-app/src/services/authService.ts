import {
  getAuth,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut as firebaseSignOut,
  sendPasswordResetEmail,
  signInWithCredential,
  signInWithPhoneNumber,
  linkWithCredential,
  updateProfile,
  getAdditionalUserInfo,
  EmailAuthProvider,
  PhoneAuthProvider,
  GoogleAuthProvider,
  ConfirmationResult,
  User,
} from '@react-native-firebase/auth';
import {
  GoogleSignin,
  statusCodes,
  isCancelledResponse,
  isErrorWithCode,
} from '@react-native-google-signin/google-signin';
import { checkEmailExists } from './authCheckService';
import { withTimeout } from '../utils/withTimeout';

GoogleSignin.configure({
  webClientId: '538676312610-i56kbeael2ibjqntv8qj90p3j2puck15.apps.googleusercontent.com',
});

const CHECK_EMAIL_TIMEOUT_MS = 15000;

export class EmailNotRegisteredError extends Error {
  constructor(email: string) {
    super(`No account found for ${email}.`);
    this.name = 'EmailNotRegisteredError';
  }
}

export type AuthUser = User;

export async function signIn(email: string, password: string): Promise<AuthUser> {
  const trimmedEmail = email.trim();
  try {
    const credential = await signInWithEmailAndPassword(getAuth(), trimmedEmail, password);
    return credential.user;
  } catch (error) {
    throw new Error(await toSignInMessage(error, trimmedEmail));
  }
}

export async function signUp(email: string, password: string): Promise<AuthUser> {
  try {
    const credential = await createUserWithEmailAndPassword(getAuth(), email.trim(), password);
    return credential.user;
  } catch (error) {
    throw new Error(toFriendlyMessage(error));
  }
}

export async function signOut(): Promise<void> {
  await firebaseSignOut(getAuth());
  try {
    await GoogleSignin.signOut();
  } catch {
  }
}

export async function resetPassword(email: string): Promise<void> {
  const trimmedEmail = email.trim();

  const exists = await withTimeout(
    checkEmailExists(trimmedEmail),
    CHECK_EMAIL_TIMEOUT_MS,
    'Could not verify this email in time. Check your internet connection and try again.',
  );

  if (!exists) {
    throw new EmailNotRegisteredError(trimmedEmail);
  }

  try {
    await sendPasswordResetEmail(getAuth(), trimmedEmail);
  } catch (error) {
    throw new Error(toFriendlyMessage(error));
  }
}

const GOOGLE_NO_ID_TOKEN_MESSAGE = 'Google sign-in did not return an ID token. Please try again.';

export async function signInWithGoogle(): Promise<AuthUser | null> {
  try {
    await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });

    const response = await GoogleSignin.signIn();

    if (isCancelledResponse(response)) {
      return null;
    }

    const { idToken } = response.data;
    if (!idToken) {
      throw new Error(GOOGLE_NO_ID_TOKEN_MESSAGE);
    }

    const credential = GoogleAuthProvider.credential(idToken);
    const userCredential = await signInWithCredential(getAuth(), credential);
    return userCredential.user;
  } catch (error) {
    throw new Error(toGoogleSignInMessage(error));
  }
}

let pendingPhoneConfirmation: ConfirmationResult | null = null;

export async function sendPhoneOtp(phoneNumber: string): Promise<void> {
  try {
    pendingPhoneConfirmation = await signInWithPhoneNumber(getAuth(), phoneNumber);
  } catch (error) {
    throw new Error(toPhoneAuthMessage(error));
  }
}

export type ConfirmPhoneOtpResult = {
  user: AuthUser;
  isNewUser: boolean;
};

export async function confirmPhoneOtp(code: string): Promise<ConfirmPhoneOtpResult> {
  if (!pendingPhoneConfirmation) {
    throw new Error('This code has expired or the session was lost. Tap "Resend code" to get a new one.');
  }

  try {
    const credential = await pendingPhoneConfirmation.confirm(code);
    pendingPhoneConfirmation = null;
    const additionalInfo = getAdditionalUserInfo(credential);
    return { user: credential.user, isNewUser: additionalInfo?.isNewUser ?? false };
  } catch (error) {
    const errorCode = getFirebaseErrorCode(error);
    if (errorCode === 'auth/code-expired' || errorCode === 'auth/session-expired') {
      pendingPhoneConfirmation = null;
    }
    throw new Error(toPhoneVerifyMessage(error));
  }
}

// Links the pending phone verification to whichever user is already signed
// in (e.g. a Google account), instead of signing in fresh as a new phone
// user. Built manually via PhoneAuthProvider.credential + the generic
// linkWithCredential, because @react-native-firebase/auth's linkWithPhoneNumber
// convenience wrapper is unimplemented -- it always throws synchronously.
export async function linkPendingPhoneCredential(code: string): Promise<AuthUser> {
  if (!pendingPhoneConfirmation) {
    throw new Error('This code has expired or the session was lost. Tap "Resend code" to get a new one.');
  }
  const currentUser = getAuth().currentUser;
  if (!currentUser) {
    throw new Error('You need to be signed in before verifying a phone number.');
  }

  try {
    const credential = PhoneAuthProvider.credential(pendingPhoneConfirmation.verificationId, code);
    const result = await linkWithCredential(currentUser, credential);
    pendingPhoneConfirmation = null;
    return result.user;
  } catch (error) {
    const errorCode = getFirebaseErrorCode(error);
    if (errorCode === 'auth/code-expired' || errorCode === 'auth/session-expired') {
      pendingPhoneConfirmation = null;
    }
    throw new Error(toPhoneVerifyMessage(error));
  }
}

export async function linkEmailPassword(email: string, password: string): Promise<AuthUser> {
  const currentUser = getAuth().currentUser;
  if (!currentUser) {
    throw new Error('You need to be signed in before linking an email and password.');
  }
  try {
    const credential = EmailAuthProvider.credential(email.trim(), password);
    const result = await linkWithCredential(currentUser, credential);
    return result.user;
  } catch (error) {
    throw new Error(toFriendlyMessage(error));
  }
}

export async function updateDisplayName(name: string): Promise<void> {
  const currentUser = getAuth().currentUser;
  if (!currentUser) {
    return;
  }
  await updateProfile(currentUser, { displayName: name.trim() });
}

function toFriendlyMessage(error: unknown): string {
  const code = getFirebaseErrorCode(error);

  switch (code) {
    case 'auth/invalid-email':
      return "That email address doesn't look valid.";
    case 'auth/user-not-found':
    case 'auth/user-disabled':
      return 'No account found with that email.';
    case 'auth/wrong-password':
    case 'auth/invalid-credential':
      return 'Incorrect email or password.';
    case 'auth/email-already-in-use':
      return 'An account with that email already exists - try logging in instead.';
    case 'auth/weak-password':
      return 'Password is too weak - use at least 6 characters.';
    case 'auth/network-request-failed':
      return 'Network error - check your internet connection and try again.';
    case 'auth/too-many-requests':
      return 'Too many attempts. Please wait a moment and try again.';
    default:
      return code ? `Something went wrong. Please try again. (${code})` : 'Something went wrong. Please try again.';
  }
}

async function toSignInMessage(error: unknown, email: string): Promise<string> {
  const code = getFirebaseErrorCode(error);

  switch (code) {
    case 'auth/invalid-email':
      return "That email address doesn't look valid.";
    case 'auth/user-not-found':
      return 'Email is incorrect. Please register now!';
    case 'auth/wrong-password':
      return 'Password Incorrect!';
    case 'auth/user-disabled':
      return 'This account has been disabled. Please contact support.';
    case 'auth/network-request-failed':
      return 'Network error - check your internet connection and try again.';
    case 'auth/too-many-requests':
      return 'Too many attempts. Please wait a moment and try again.';
    case 'auth/invalid-credential': {
      const exists = await withTimeout(
        checkEmailExists(email),
        CHECK_EMAIL_TIMEOUT_MS,
        'Could not verify your login in time. Check your internet connection and try again.',
      ).catch(() => null);

      if (exists === false) {
        return 'Email is incorrect. Please register now!';
      }
      if (exists === true) {
        return 'Password Incorrect!';
      }
      return 'The email or password you entered is incorrect. Please try again.';
    }
    default:
      return code ? `Something went wrong. Please try again. (${code})` : 'Something went wrong. Please try again.';
  }
}

function toGoogleSignInMessage(error: unknown): string {
  if (isErrorWithCode(error)) {
    switch (error.code) {
      case statusCodes.IN_PROGRESS:
        return 'A sign-in is already in progress. Please wait.';
      case statusCodes.PLAY_SERVICES_NOT_AVAILABLE:
        return 'Google Play Services is required for Google Sign-In on this device.';
      default:
        break;
    }
  }

  if (error instanceof Error && error.message === GOOGLE_NO_ID_TOKEN_MESSAGE) {
    return error.message;
  }

  return toFriendlyMessage(error);
}

function toPhoneAuthMessage(error: unknown): string {
  const code = getFirebaseErrorCode(error);

  switch (code) {
    case 'auth/invalid-phone-number':
      return "That doesn't look like a valid phone number.";
    case 'auth/too-many-requests':
      return 'Too many attempts. Please wait a moment and try again.';
    case 'auth/quota-exceeded':
      return 'SMS limit reached for this project right now. Please try again later.';
    case 'auth/network-request-failed':
      return 'Network error - check your internet connection and try again.';
    case 'auth/captcha-check-failed':
      return 'Could not verify this device. Please try again, or use a device with Google Play services.';
    default:
      return code ? `Something went wrong. Please try again. (${code})` : 'Something went wrong. Please try again.';
  }
}

function toPhoneVerifyMessage(error: unknown): string {
  const errorCode = getFirebaseErrorCode(error);

  switch (errorCode) {
    case 'auth/invalid-verification-code':
      return "That code doesn't match. Please check it and try again.";
    case 'auth/code-expired':
    case 'auth/session-expired':
      return 'This code has expired. Tap "Resend code" to get a new one.';
    case 'auth/network-request-failed':
      return 'Network error - check your internet connection and try again.';
    default:
      return errorCode
        ? `Something went wrong. Please try again. (${errorCode})`
        : 'Something went wrong. Please try again.';
  }
}

function getFirebaseErrorCode(error: unknown): string | undefined {
  if (typeof error === 'object' && error !== null && 'code' in error) {
    const { code } = error as { code: unknown };
    return typeof code === 'string' ? code : undefined;
  }
  return undefined;
}
