import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import {
  DEFAULT_MONETIZATION_CONFIG,
  evaluateExportEligibility,
  isOwnerAdminEmail,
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
  signInWithGoogle: () => Promise<void>;
  signOutUser: () => Promise<void>;
  refreshAccount: () => Promise<void>;
  refreshConfig: () => Promise<void>;
  recordVideoExportUsage: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [account, setAccount] = useState<UserAccount | null>(null);
  const [config, setConfig] = useState<MonetizationConfig>(DEFAULT_MONETIZATION_CONFIG);
  const [userOrders, setUserOrders] = useState<PaymentOrder[]>([]);
  const [authError, setAuthError] = useState<string | null>(null);

  const refreshConfig = useCallback(async () => {
    try {
      const loaded = await fetchMonetizationConfig();
      setConfig(loaded);
    } catch {
      // Keep default config gracefully if Firestore is unreachable or rules deny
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
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Sign-in failed. Please try again.';
      setAuthError(msg);
    }
  }, []);

  const signOutUser = useCallback(async () => {
    setAuthError(null);
    await signOut(auth);
    setAccount(null);
    setUserOrders([]);
  }, []);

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
      signInWithGoogle,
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
      signInWithGoogle,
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
