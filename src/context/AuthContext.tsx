import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  RecaptchaVerifier,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPhoneNumber,
  signInWithPopup,
  signOut,
  updateProfile,
  type ConfirmationResult,
  type User,
} from 'firebase/auth';
import {
  DEFAULT_MONETIZATION_CONFIG,
  evaluateExportEligibility,
  isOwnerAdminEmail,
  normalizeIndianPhoneNumber,
  validateEmailInput,
} from '../engine/monetization';
import { auth, googleProvider } from '../firebase/client';
import {
  consumeVideoExportQuota,
  ensureUserAccount,
  fetchMonetizationConfig,
  fetchUserOrders,
} from '../firebase/monetizationService';
import type {
  ExportEligibility,
  MonetizationConfig,
  PaymentOrder,
  UserAccount,
} from '../types/monetization';

interface AuthContextValue {
  authReady: boolean;
  user: User | null;
  account: UserAccount | null;
  isAdmin: boolean;
  config: MonetizationConfig;
  eligibility: ExportEligibility;
  userOrders: PaymentOrder[];
  authError: string | null;
  authNotice: string | null;
  authBusy: boolean;
  phoneOtpSentTo: string | null;
  authModalOpen: boolean;
  openAuthModal: () => void;
  closeAuthModal: () => void;
  clearAuthMessages: () => void;
  signInWithGoogle: () => Promise<void>;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  signUpWithEmail: (email: string, password: string, displayName?: string) => Promise<void>;
  resetEmailPassword: (email: string) => Promise<void>;
  sendPhoneOtp: (rawPhone: string, recaptchaContainerId: string) => Promise<void>;
  verifyPhoneOtp: (otpCode: string) => Promise<void>;
  resetPhoneOtpFlow: () => void;
  signOutUser: () => Promise<void>;
  refreshAccount: () => Promise<void>;
  refreshConfig: () => Promise<void>;
  recordVideoExportUsage: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function formatFirebaseAuthError(err: unknown): string {
  const code =
    err && typeof err === 'object' && 'code' in err
      ? String((err as { code?: string }).code)
      : '';
  switch (code) {
    case 'auth/operation-not-allowed':
      return 'This sign-in method is not enabled yet in Firebase Console. Enable Email/Password and Phone under Authentication -> Sign-in method.';
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Incorrect email or password. Please check your details or create a new account.';
    case 'auth/email-already-in-use':
      return 'An account with this email already exists. Switch to Sign In instead.';
    case 'auth/weak-password':
      return 'Password must be at least 6 characters long.';
    case 'auth/invalid-email':
      return 'Please enter a valid email address.';
    case 'auth/invalid-phone-number':
      return 'Please enter a valid phone number (e.g. +919876543210).';
    case 'auth/invalid-verification-code':
      return 'Invalid OTP code. Please check the 6-digit SMS code and try again.';
    case 'auth/code-expired':
      return 'OTP expired. Please request a new OTP.';
    case 'auth/too-many-requests':
      return 'Too many attempts. Please wait a moment and try again.';
    case 'auth/popup-closed-by-user':
      return 'Google sign-in popup was closed before finishing.';
    case 'auth/captcha-check-failed':
      return 'reCAPTCHA verification failed. Please refresh and try again.';
    case 'auth/billing-not-enabled':
      return 'SMS Phone OTP requires Firebase Blaze plan (or Firebase test phone numbers) in Firebase Console.';
    default:
      return err instanceof Error ? err.message : 'Authentication failed. Please try again.';
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [account, setAccount] = useState<UserAccount | null>(null);
  const [config, setConfig] = useState<MonetizationConfig>(DEFAULT_MONETIZATION_CONFIG);
  const [userOrders, setUserOrders] = useState<PaymentOrder[]>([]);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authNotice, setAuthNotice] = useState<string | null>(null);
  const [authBusy, setAuthBusy] = useState(false);
  const [phoneOtpSentTo, setPhoneOtpSentTo] = useState<string | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);

  const confirmationRef = useRef<ConfirmationResult | null>(null);
  const recaptchaRef = useRef<RecaptchaVerifier | null>(null);

  const clearRecaptcha = useCallback(() => {
    if (recaptchaRef.current) {
      try {
        recaptchaRef.current.clear();
      } catch {
        // Ignore cleanup errors if DOM container already unmounted
      }
      recaptchaRef.current = null;
    }
  }, []);

  const clearAuthMessages = useCallback(() => {
    setAuthError(null);
    setAuthNotice(null);
  }, []);

  const resetPhoneOtpFlow = useCallback(() => {
    confirmationRef.current = null;
    setPhoneOtpSentTo(null);
    clearRecaptcha();
    setAuthError(null);
    setAuthNotice(null);
  }, [clearRecaptcha]);

  const openAuthModal = useCallback(() => {
    setAuthError(null);
    setAuthNotice(null);
    setAuthModalOpen(true);
  }, []);

  const closeAuthModal = useCallback(() => {
    setAuthModalOpen(false);
    resetPhoneOtpFlow();
  }, [resetPhoneOtpFlow]);

  const refreshConfig = useCallback(async () => {
    try {
      const loaded = await fetchMonetizationConfig();
      setConfig(loaded);
    } catch {
      setConfig(DEFAULT_MONETIZATION_CONFIG);
    }
  }, []);

  const refreshAccount = useCallback(async () => {
    const activeUser = auth.currentUser;
    if (!activeUser) {
      setAccount(null);
      setUserOrders([]);
      return;
    }
    try {
      const [acc, orders] = await Promise.all([
        ensureUserAccount(activeUser),
        fetchUserOrders(activeUser.uid),
      ]);
      setAccount(acc);
      setUserOrders(orders);
    } catch (err) {
      console.error('Account sync error:', err);
    }
  }, []);

  useEffect(() => {
    void refreshConfig();
  }, [refreshConfig]);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);
      if (firebaseUser) {
        setAuthModalOpen(false);
        void refreshAccount();
      } else {
        setAccount(null);
        setUserOrders([]);
      }
    });
    return unsub;
  }, [refreshAccount]);

  const isAdmin = useMemo(
    () => isOwnerAdminEmail(user?.email, user?.emailVerified),
    [user?.email, user?.emailVerified]
  );

  const eligibility = useMemo(
    () => evaluateExportEligibility(account, config),
    [account, config]
  );

  const signInWithGoogle = useCallback(async () => {
    setAuthError(null);
    setAuthNotice(null);
    setAuthBusy(true);
    try {
      await signInWithPopup(auth, googleProvider);
      setAuthModalOpen(false);
    } catch (err) {
      setAuthError(formatFirebaseAuthError(err));
    } finally {
      setAuthBusy(false);
    }
  }, []);

  const signInWithEmail = useCallback(async (email: string, password: string) => {
    setAuthError(null);
    setAuthNotice(null);
    const cleanEmail = email.trim();
    if (!validateEmailInput(cleanEmail)) {
      setAuthError('Please enter a valid email address.');
      return;
    }
    if (password.length < 6) {
      setAuthError('Password must be at least 6 characters.');
      return;
    }
    setAuthBusy(true);
    try {
      await signInWithEmailAndPassword(auth, cleanEmail, password);
      setAuthModalOpen(false);
    } catch (err) {
      setAuthError(formatFirebaseAuthError(err));
    } finally {
      setAuthBusy(false);
    }
  }, []);

  const signUpWithEmail = useCallback(
    async (email: string, password: string, displayName?: string) => {
      setAuthError(null);
      setAuthNotice(null);
      const cleanEmail = email.trim();
      if (!validateEmailInput(cleanEmail)) {
        setAuthError('Please enter a valid email address.');
        return;
      }
      if (password.length < 6) {
        setAuthError('Please choose a password with at least 6 characters.');
        return;
      }
      setAuthBusy(true);
      try {
        const cred = await createUserWithEmailAndPassword(auth, cleanEmail, password);
        const trimmedName = displayName?.trim();
        if (trimmedName) {
          await updateProfile(cred.user, { displayName: trimmedName.slice(0, 80) });
        }
        try {
          await sendEmailVerification(cred.user);
        } catch {
          // Non-blocking verification email
        }
        setAuthModalOpen(false);
      } catch (err) {
        setAuthError(formatFirebaseAuthError(err));
      } finally {
        setAuthBusy(false);
      }
    },
    []
  );

  const resetEmailPassword = useCallback(async (email: string) => {
    setAuthError(null);
    setAuthNotice(null);
    const cleanEmail = email.trim();
    if (!validateEmailInput(cleanEmail)) {
      setAuthError('Enter your email address above first to receive a password reset link.');
      return;
    }
    setAuthBusy(true);
    try {
      await sendPasswordResetEmail(auth, cleanEmail);
      setAuthNotice(`Password reset link sent to ${cleanEmail}.`);
    } catch (err) {
      setAuthError(formatFirebaseAuthError(err));
    } finally {
      setAuthBusy(false);
    }
  }, []);

  const sendPhoneOtp = useCallback(
    async (rawPhone: string, recaptchaContainerId: string) => {
      setAuthError(null);
      setAuthNotice(null);
      const normalized = normalizeIndianPhoneNumber(rawPhone);
      if (!normalized.valid) {
        setAuthError(normalized.error || 'Invalid phone number.');
        return;
      }
      setAuthBusy(true);
      try {
        clearRecaptcha();
        const verifier = new RecaptchaVerifier(auth, recaptchaContainerId, {
          size: 'invisible',
        });
        recaptchaRef.current = verifier;
        const result = await signInWithPhoneNumber(auth, normalized.e164, verifier);
        confirmationRef.current = result;
        setPhoneOtpSentTo(normalized.e164);
        setAuthNotice(`6-digit OTP sent to ${normalized.e164}.`);
      } catch (err) {
        clearRecaptcha();
        setAuthError(formatFirebaseAuthError(err));
      } finally {
        setAuthBusy(false);
      }
    },
    [clearRecaptcha]
  );

  const verifyPhoneOtp = useCallback(
    async (otpCode: string) => {
      setAuthError(null);
      setAuthNotice(null);
      const cleanOtp = otpCode.replace(/\s+/g, '');
      if (!/^[0-9]{6}$/.test(cleanOtp)) {
        setAuthError('Please enter the 6-digit OTP sent to your phone.');
        return;
      }
      if (!confirmationRef.current) {
        setAuthError('Please request an OTP first.');
        return;
      }
      setAuthBusy(true);
      try {
        await confirmationRef.current.confirm(cleanOtp);
        confirmationRef.current = null;
        setPhoneOtpSentTo(null);
        clearRecaptcha();
        setAuthModalOpen(false);
      } catch (err) {
        setAuthError(formatFirebaseAuthError(err));
      } finally {
        setAuthBusy(false);
      }
    },
    [clearRecaptcha]
  );

  const signOutUser = useCallback(async () => {
    setAuthError(null);
    setAuthNotice(null);
    resetPhoneOtpFlow();
    await signOut(auth);
    setAccount(null);
    setUserOrders([]);
  }, [resetPhoneOtpFlow]);

  const recordVideoExportUsage = useCallback(async () => {
    if (!account) return;
    const currentEligibility = evaluateExportEligibility(account, config);
    if (!currentEligibility.allowed) return;
    const updated = await consumeVideoExportQuota(account, currentEligibility);
    setAccount(updated);
  }, [account, config]);

  const value = useMemo<AuthContextValue>(
    () => ({
      authReady,
      user,
      account,
      isAdmin,
      config,
      eligibility,
      userOrders,
      authError,
      authNotice,
      authBusy,
      phoneOtpSentTo,
      authModalOpen,
      openAuthModal,
      closeAuthModal,
      clearAuthMessages,
      signInWithGoogle,
      signInWithEmail,
      signUpWithEmail,
      resetEmailPassword,
      sendPhoneOtp,
      verifyPhoneOtp,
      resetPhoneOtpFlow,
      signOutUser,
      refreshAccount,
      refreshConfig,
      recordVideoExportUsage,
    }),
    [
      authReady,
      user,
      account,
      isAdmin,
      config,
      eligibility,
      userOrders,
      authError,
      authNotice,
      authBusy,
      phoneOtpSentTo,
      authModalOpen,
      openAuthModal,
      closeAuthModal,
      clearAuthMessages,
      signInWithGoogle,
      signInWithEmail,
      signUpWithEmail,
      resetEmailPassword,
      sendPhoneOtp,
      verifyPhoneOtp,
      resetPhoneOtpFlow,
      signOutUser,
      refreshAccount,
      refreshConfig,
      recordVideoExportUsage,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
