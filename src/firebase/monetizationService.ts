import type { User } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  DEFAULT_MONETIZATION_CONFIG,
  sanitizeExternalPaymentUrl,
  validateUtrReference,
} from '../engine/monetization';
import type {
  ExportEligibility,
  MonetizationConfig,
  PaymentMethod,
  PaymentOrder,
  SubscriptionPlan,
  SubscriptionPlanId,
  UserAccount,
} from '../types/monetization';
import { db, handleFirestoreError, OperationType } from './client';

function timestampToMs(val: unknown): number {
  if (val instanceof Timestamp) return val.toMillis();
  if (typeof val === 'number') return val;
  if (val && typeof val === 'object' && 'seconds' in val) {
    return Number((val as { seconds: number }).seconds) * 1000;
  }
  return Date.now();
}

export async function fetchMonetizationConfig(): Promise<MonetizationConfig> {
  const path = 'config/monetization';
  try {
    const snap = await getDoc(doc(db, 'config', 'monetization'));
    if (!snap.exists()) {
      return DEFAULT_MONETIZATION_CONFIG;
    }
    const data = snap.data() as Partial<MonetizationConfig>;
    return {
      freeVideoLimit:
        typeof data.freeVideoLimit === 'number'
          ? data.freeVideoLimit
          : DEFAULT_MONETIZATION_CONFIG.freeVideoLimit,
      upiId: typeof data.upiId === 'string' ? data.upiId : '',
      merchantName:
        typeof data.merchantName === 'string' && data.merchantName.trim()
          ? data.merchantName
          : DEFAULT_MONETIZATION_CONFIG.merchantName,
      bankAccountHolder:
        typeof data.bankAccountHolder === 'string' ? data.bankAccountHolder : '',
      bankName: typeof data.bankName === 'string' ? data.bankName : '',
      bankAccountNumber:
        typeof data.bankAccountNumber === 'string' ? data.bankAccountNumber : '',
      bankIfscCode: typeof data.bankIfscCode === 'string' ? data.bankIfscCode : '',
      paymentLink: typeof data.paymentLink === 'string' ? data.paymentLink : '',
      supportContact:
        typeof data.supportContact === 'string'
          ? data.supportContact
          : DEFAULT_MONETIZATION_CONFIG.supportContact,
      plans:
        Array.isArray(data.plans) && data.plans.length > 0
          ? (data.plans as SubscriptionPlan[])
          : DEFAULT_MONETIZATION_CONFIG.plans,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveMonetizationConfig(config: MonetizationConfig): Promise<void> {
  const path = 'config/monetization';
  const cleanLink = config.paymentLink.trim()
    ? sanitizeExternalPaymentUrl(config.paymentLink) ?? ''
    : '';
  const payload = {
    freeVideoLimit: Math.max(0, Math.min(100, Math.round(config.freeVideoLimit))),
    upiId: config.upiId.trim().slice(0, 120),
    merchantName: (config.merchantName.trim() || 'ToonCraft Studio').slice(0, 80),
    bankAccountHolder: config.bankAccountHolder.trim().slice(0, 100),
    bankName: config.bankName.trim().slice(0, 100),
    bankAccountNumber: config.bankAccountNumber.replace(/\s+/g, '').slice(0, 24),
    bankIfscCode: config.bankIfscCode.trim().toUpperCase().slice(0, 11),
    paymentLink: cleanLink.slice(0, 240),
    supportContact: config.supportContact.trim().slice(0, 120),
    plans: config.plans.slice(0, 10).map((p) => ({
      ...p,
      name: p.name.trim().slice(0, 60),
      priceInr: Math.max(1, Math.min(100000, Math.round(p.priceInr))),
      videoCredits: p.videoCredits === -1 ? -1 : Math.max(1, Math.round(p.videoCredits)),
      validityDays: Math.max(1, Math.min(3650, Math.round(p.validityDays))),
    })),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'config', 'monetization'), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function ensureUserAccount(user: User): Promise<UserAccount> {
  const path = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const data = snap.data() as Partial<UserAccount>;
      return {
        uid: data.uid ?? user.uid,
        email: data.email ?? '',
        phoneNumber: data.phoneNumber ?? '',
        displayName: data.displayName ?? 'Creator',
        planId: data.planId ?? 'free',
        freeExportsUsed: data.freeExportsUsed ?? 0,
        paidExportsRemaining: data.paidExportsRemaining ?? 0,
        totalExports: data.totalExports ?? 0,
        subscriptionExpiresAt: data.subscriptionExpiresAt ?? 0,
        createdAt: data.createdAt,
        updatedAt: data.updatedAt,
      };
    }
    const fallbackName =
      user.displayName ||
      user.email?.split('@')[0] ||
      user.phoneNumber ||
      'Creator';
    const newAccount = {
      uid: user.uid,
      email: (user.email ?? '').slice(0, 180),
      phoneNumber: (user.phoneNumber ?? '').slice(0, 20),
      displayName: fallbackName.slice(0, 80),
      planId: 'free' as const,
      freeExportsUsed: 0,
      paidExportsRemaining: 0,
      totalExports: 0,
      subscriptionExpiresAt: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(ref, newAccount);
    return {
      ...newAccount,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function consumeVideoExportQuota(
  account: UserAccount,
  eligibility: ExportEligibility
): Promise<UserAccount> {
  const path = `users/${account.uid}`;
  const ref = doc(db, 'users', account.uid);

  try {
    if (eligibility.mode === 'free') {
      const nextFree = account.freeExportsUsed + 1;
      const nextTotal = account.totalExports + 1;
      await updateDoc(ref, {
        freeExportsUsed: nextFree,
        totalExports: nextTotal,
        updatedAt: serverTimestamp(),
      });
      return { ...account, freeExportsUsed: nextFree, totalExports: nextTotal };
    }

    if (eligibility.mode === 'paid' || eligibility.mode === 'unlimited') {
      const nextPaid =
        account.paidExportsRemaining === -1
          ? -1
          : Math.max(0, account.paidExportsRemaining - 1);
      const nextTotal = account.totalExports + 1;
      await updateDoc(ref, {
        paidExportsRemaining: nextPaid,
        totalExports: nextTotal,
        updatedAt: serverTimestamp(),
      });
      return { ...account, paidExportsRemaining: nextPaid, totalExports: nextTotal };
    }

    return account;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function submitPaymentOrder(
  user: User,
  plan: SubscriptionPlan,
  utrReference: string,
  paymentMethod: PaymentMethod
): Promise<PaymentOrder> {
  const validation = validateUtrReference(utrReference);
  if (!validation.valid) {
    throw new Error(validation.error || 'Invalid transaction reference.');
  }

  const orderId = `ord_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  const path = `paymentOrders/${orderId}`;
  const fallbackName =
    user.displayName || user.email?.split('@')[0] || user.phoneNumber || 'Creator';
  const payload = {
    uid: user.uid,
    userEmail: (user.email ?? '').slice(0, 180),
    userPhone: (user.phoneNumber ?? '').slice(0, 20),
    userName: fallbackName.slice(0, 80),
    planId: plan.id,
    planName: plan.name.slice(0, 60),
    amountInr: Math.round(plan.priceInr),
    utrReference: validation.clean,
    paymentMethod,
    status: 'pending' as const,
    adminNote: '',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'paymentOrders', orderId), payload);
    const now = Date.now();
    return {
      id: orderId,
      uid: payload.uid,
      userEmail: payload.userEmail,
      userPhone: payload.userPhone,
      userName: payload.userName,
      planId: payload.planId,
      planName: payload.planName,
      amountInr: payload.amountInr,
      utrReference: payload.utrReference,
      paymentMethod: payload.paymentMethod,
      status: 'pending',
      adminNote: '',
      createdAtMs: now,
      updatedAtMs: now,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function fetchUserOrders(uid: string): Promise<PaymentOrder[]> {
  const path = 'paymentOrders';
  try {
    const q = query(
      collection(db, 'paymentOrders'),
      where('uid', '==', uid),
      limit(30)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: d.id,
          uid: data.uid,
          userEmail: data.userEmail ?? '',
          userPhone: data.userPhone ?? '',
          userName: data.userName ?? 'Creator',
          planId: data.planId,
          planName: data.planName,
          amountInr: data.amountInr,
          utrReference: data.utrReference,
          paymentMethod: data.paymentMethod,
          status: data.status,
          adminNote: data.adminNote ?? '',
          createdAtMs: timestampToMs(data.createdAt),
          updatedAtMs: timestampToMs(data.updatedAt),
        } as PaymentOrder;
      })
      .sort((a, b) => b.createdAtMs - a.createdAtMs);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchAllOrdersAdmin(): Promise<PaymentOrder[]> {
  const path = 'paymentOrders';
  try {
    const q = query(
      collection(db, 'paymentOrders'),
      orderBy('createdAt', 'desc'),
      limit(150)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        uid: data.uid,
        userEmail: data.userEmail ?? '',
        userPhone: data.userPhone ?? '',
        userName: data.userName ?? 'Creator',
        planId: data.planId,
        planName: data.planName,
        amountInr: data.amountInr,
        utrReference: data.utrReference,
        paymentMethod: data.paymentMethod,
        status: data.status,
        adminNote: data.adminNote ?? '',
        createdAtMs: timestampToMs(data.createdAt),
        updatedAtMs: timestampToMs(data.updatedAt),
      } as PaymentOrder;
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchAllUsersAdmin(): Promise<UserAccount[]> {
  const path = 'users';
  try {
    const q = query(collection(db, 'users'), limit(150));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data() as Partial<UserAccount>;
      return {
        uid: data.uid ?? d.id,
        email: data.email ?? '',
        phoneNumber: data.phoneNumber ?? '',
        displayName: data.displayName ?? 'Creator',
        planId: data.planId ?? 'free',
        freeExportsUsed: data.freeExportsUsed ?? 0,
        paidExportsRemaining: data.paidExportsRemaining ?? 0,
        totalExports: data.totalExports ?? 0,
        subscriptionExpiresAt: data.subscriptionExpiresAt ?? 0,
        createdAt: data.createdAt,
        updatedAt: data.updatedAt,
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

/**
 * Atomically approves a pending payment order and activates the user's paid subscription plan.
 */
export async function approvePaymentOrderAdmin(
  order: PaymentOrder,
  plan: SubscriptionPlan,
  adminNote = 'Verified & activated'
): Promise<void> {
  const path = `paymentOrders/${order.id}`;
  try {
    const batch = writeBatch(db);
    const orderRef = doc(db, 'paymentOrders', order.id);
    const userRef = doc(db, 'users', order.uid);

    const expiryMs = Date.now() + plan.validityDays * 24 * 60 * 60 * 1000;

    batch.update(orderRef, {
      status: 'approved',
      adminNote: adminNote.slice(0, 200),
      updatedAt: serverTimestamp(),
    });

    batch.update(userRef, {
      planId: plan.id,
      paidExportsRemaining: plan.videoCredits,
      subscriptionExpiresAt: expiryMs,
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function rejectPaymentOrderAdmin(
  orderId: string,
  adminNote = 'Payment not matched'
): Promise<void> {
  const path = `paymentOrders/${orderId}`;
  try {
    await updateDoc(doc(db, 'paymentOrders', orderId), {
      status: 'rejected',
      adminNote: adminNote.slice(0, 200),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateUserSubscriptionAdmin(
  userId: string,
  planId: SubscriptionPlanId,
  paidExportsRemaining: number,
  validityDays: number,
  resetFreeUsed?: boolean
): Promise<void> {
  const path = `users/${userId}`;
  try {
    const expiryMs =
      planId === 'free' ? 0 : Date.now() + Math.max(1, validityDays) * 24 * 60 * 60 * 1000;
    const patch: Record<string, unknown> = {
      planId,
      paidExportsRemaining: planId === 'free' ? 0 : paidExportsRemaining,
      subscriptionExpiresAt: expiryMs,
      updatedAt: serverTimestamp(),
    };
    if (resetFreeUsed) {
      patch.freeExportsUsed = 0;
    }
    await updateDoc(doc(db, 'users', userId), patch);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}
