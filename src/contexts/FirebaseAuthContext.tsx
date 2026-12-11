import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  getAdditionalUserInfo,
  onAuthStateChanged,
  sendEmailVerification,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  User,
} from 'firebase/auth';
import { auth, googleProvider } from '../firebase';
import { INITIAL_PREFERENCES } from '../data/initialData';
import {
  checkUsernameAvailability,
  isValidUsernameFormat,
  normalizeUsername,
} from '../utils/firebaseSync';
import { recordAuthEventInRTDB, saveProfileToRTDB } from '../utils/realtimeDbSync';
import { syncPublicProfileToCloud } from '../utils/socialService';

interface FirebaseAuthContextValue {
  user: User | null;
  authReady: boolean;
  signingIn: boolean;
  authError: string | null;
  signInWithGoogle: () => Promise<User | null>;
  signInWithEmail: (email: string, password: string) => Promise<User | null>;
  signUpWithEmail: (
    name: string,
    email: string,
    password: string,
    username: string
  ) => Promise<User | null>;
  resendVerificationEmail: () => Promise<boolean>;
  signOutAccount: () => Promise<void>;
  clearAuthError: () => void;
}

const FirebaseAuthContext = createContext<FirebaseAuthContextValue | null>(null);

function formatAuthError(err: unknown, fallback: string): string {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: string }).code)
      : '';

  switch (code) {
    case 'auth/unauthorized-domain':
      return 'Sign-in is not authorized on this domain yet. Please try again shortly.';
    case 'auth/operation-not-allowed':
      return 'Email and password sign-in is currently unavailable. Please use Continue with Google instead.';
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Invalid email or password. Please check your credentials and try again.';
    case 'auth/email-already-in-use':
      return 'An account with this email already exists. Try switching to Log In instead.';
    case 'auth/weak-password':
      return 'Password should be at least 6 characters long.';
    case 'auth/invalid-email':
      return 'Please enter a valid email address.';
    case 'auth/too-many-requests':
      return 'Too many attempts. Please wait a moment before trying again.';
    default: {
      if (err instanceof Error && err.message) {
        const cleaned = err.message
          .replace(/firebase:\s*/gi, '')
          .replace(/\s*\(auth\/[^)]+\)\.?/gi, '')
          .trim();
        return cleaned || fallback;
      }
      return fallback;
    }
  }
}

export const FirebaseAuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
    });
    return unsubscribe;
  }, []);

  const signInWithGoogle = useCallback(async (): Promise<User | null> => {
    setSigningIn(true);
    setAuthError(null);
    try {
      const result = await signInWithPopup(auth, googleProvider);
      // Immediately commit user state so workspace hydration begins on this exact tick
      setUser(result.user);
      setAuthReady(true);
      const isNew = Boolean(getAdditionalUserInfo(result)?.isNewUser);
      void recordAuthEventInRTDB(result.user, isNew ? 'signup' : 'login', 'google');
      return result.user;
    } catch (err: unknown) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: string }).code)
          : '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        return null;
      }
      setAuthError(formatAuthError(err, 'Unable to sign in with Google right now.'));
      return null;
    } finally {
      setSigningIn(false);
    }
  }, []);

  const signInWithEmail = useCallback(
    async (email: string, password: string): Promise<User | null> => {
      setSigningIn(true);
      setAuthError(null);
      try {
        const result = await signInWithEmailAndPassword(auth, email.trim(), password);
        void recordAuthEventInRTDB(result.user, 'login', 'email');
        return result.user;
      } catch (err: unknown) {
        setAuthError(formatAuthError(err, 'Unable to log in with email right now.'));
        return null;
      } finally {
        setSigningIn(false);
      }
    },
    []
  );

  const signUpWithEmail = useCallback(
    async (
      name: string,
      email: string,
      password: string,
      username: string
    ): Promise<User | null> => {
      setSigningIn(true);
      setAuthError(null);
      try {
        const cleanedUsername = normalizeUsername(username);
        if (!isValidUsernameFormat(cleanedUsername)) {
          setAuthError('Please enter a valid username (3–24 lowercase letters, numbers, or underscores).');
          return null;
        }

        const availability = await checkUsernameAvailability(cleanedUsername);
        if (availability === 'taken') {
          setAuthError(`@${cleanedUsername} is already taken. Please pick another unique username.`);
          return null;
        }

        const result = await createUserWithEmailAndPassword(auth, email.trim(), password);
        const trimmedName = name.trim() || cleanedUsername;
        if (trimmedName) {
          await updateProfile(result.user, { displayName: trimmedName });
        }
        void recordAuthEventInRTDB(result.user, 'signup', 'email', trimmedName);

        const initialPrefs = {
          ...INITIAL_PREFERENCES,
          studentName: trimmedName,
          username: cleanedUsername,
          handle: `@${cleanedUsername}`,
          bio: '',
          phoneNumber: '',
          showPhonePublicly: false,
          location: '',
          website: '',
          studyInterests: '',
        };
        await Promise.all([
          saveProfileToRTDB(result.user, initialPrefs),
          syncPublicProfileToCloud(result.user, initialPrefs, {
            focusHours: 0,
            notesCount: 0,
            streakDays: 1,
          }),
        ]);

        // Send verification email in background so sign-up enters workspace immediately
        void sendEmailVerification(result.user).catch(() => {});
        setUser(auth.currentUser ?? result.user);
        return result.user;
      } catch (err: unknown) {
        setAuthError(formatAuthError(err, 'Unable to create your account right now.'));
        return null;
      } finally {
        setSigningIn(false);
      }
    },
    []
  );

  const resendVerificationEmail = useCallback(async (): Promise<boolean> => {
    if (!auth.currentUser) return false;
    try {
      await sendEmailVerification(auth.currentUser);
      return true;
    } catch {
      return false;
    }
  }, []);

  const signOutAccount = useCallback(async () => {
    setAuthError(null);
    const current = auth.currentUser;
    if (current) {
      const provider: 'google' | 'email' = current.providerData.some(
        (p) => p.providerId === 'google.com'
      )
        ? 'google'
        : 'email';
      void recordAuthEventInRTDB(current, 'logout', provider);
    }
    await signOut(auth);
  }, []);

  const clearAuthError = useCallback(() => setAuthError(null), []);

  return (
    <FirebaseAuthContext.Provider
      value={{
        user,
        authReady,
        signingIn,
        authError,
        signInWithGoogle,
        signInWithEmail,
        signUpWithEmail,
        resendVerificationEmail,
        signOutAccount,
        clearAuthError,
      }}
    >
      {children}
    </FirebaseAuthContext.Provider>
  );
};

export function useFirebaseAuth(): FirebaseAuthContextValue {
  const ctx = useContext(FirebaseAuthContext);
  if (!ctx) {
    throw new Error('useFirebaseAuth must be used inside FirebaseAuthProvider');
  }
  return ctx;
}
