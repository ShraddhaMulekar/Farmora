import { useContext } from 'react';
import { AuthContext } from '../context/AuthContext';
import {
  confirmPhoneOtp,
  linkEmailPassword,
  linkPendingPhoneCredential,
  resetPassword,
  sendPhoneOtp,
  signIn,
  signInWithGoogle,
  signOut,
  signUp,
  updateDisplayName,
} from '../services/authService';

export function useAuth() {
  const context = useContext(AuthContext);

  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider.');
  }

  return {
    user: context.user,
    initializing: context.initializing,
    signIn,
    signUp,
    signOut,
    resetPassword,
    signInWithGoogle,
    sendPhoneOtp,
    confirmPhoneOtp,
    linkPendingPhoneCredential,
    linkEmailPassword,
    updateDisplayName,
  };
}
