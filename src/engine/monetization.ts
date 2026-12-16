import type {
  EarningsSummary,
  ExportEligibility,
  MonetizationConfig,
  PaidPlanId,
  PaymentOrder,
  SubscriptionPlan,
  UserAccount,
} from '../types/monetization';

export const OWNER_ADMIN_EMAIL = 'thakursunita98133@gmail.com';

export const DEFAULT_PLANS: SubscriptionPlan[] = [
  {
    id: 'plan_99',
    name: 'Starter Pack',
    priceInr: 99,
    videoCredits: 15,
    validityDays: 30,
    maxResolution: '720p',
    tagline: 'For new cartoon creators',
    perks: [
      '15 HD cartoon video exports',
      'No video duration limit',
      '30 days validity',
      'All 11+ cartoon & family characters',
    ],
  },
  {
    id: 'plan_199',
    name: 'Creator Plus',
    priceInr: 199,
    videoCredits: 40,
    validityDays: 30,
    maxResolution: '1080p',
    tagline: 'For weekly YouTube channels',
    perks: [
      '40 Full HD (1080p) video exports',
      'No video duration limit',
      '30 days validity',
      'Custom voiceover & BGM mixing',
    ],
  },
  {
    id: 'plan_299',
    name: 'Pro Studio',
    priceInr: 299,
    videoCredits: -1,
    validityDays: 30,
    maxResolution: '1080p',
    highlight: true,
    tagline: 'Most popular for daily uploads',
    perks: [
      'Unlimited 1080p video exports',
      'No video duration limit',
      '30 days full studio access',
      'Bulk script importer + custom backdrops',
    ],
  },
  {
    id: 'plan_350',
    name: 'Super Creator',
    priceInr: 350,
    videoCredits: -1,
    validityDays: 60,
    maxResolution: '1080p',
    tagline: '2 months unlimited cartoon power',
    perks: [
      'Unlimited 1080p video exports',
      '60 days (2 months) validity',
      '16:9 YouTube + 9:16 Reels/Shorts',
      'Full commercial cartoon usage',
    ],
  },
  {
    id: 'plan_849',
    name: 'Annual Empire',
    priceInr: 849,
    videoCredits: -1,
    validityDays: 365,
    maxResolution: '1080p',
    tagline: 'Best value for full-year studios',
    perks: [
      'Unlimited 1080p exports all year',
      '365 days (1 full year) validity',
      'Save over 75% vs monthly plans',
      'Priority access to new cartoon packs',
    ],
  },
];

export const DEFAULT_MONETIZATION_CONFIG: MonetizationConfig = {
  freeVideoLimit: 3,
  upiId: '',
  merchantName: 'ToonCraft Studio',
  bankAccountHolder: '',
  bankName: '',
  bankAccountNumber: '',
  bankIfscCode: '',
  paymentLink: '',
  supportContact: OWNER_ADMIN_EMAIL,
  plans: DEFAULT_PLANS,
};

export function isOwnerAdminEmail(email?: string | null, emailVerified?: boolean): boolean {
  if (!email || !emailVerified) return false;
  return email.trim().toLowerCase() === OWNER_ADMIN_EMAIL.toLowerCase();
}

export function getPlanById(
  config: MonetizationConfig,
  planId: string
): SubscriptionPlan | undefined {
  return config.plans.find((p) => p.id === planId);
}

/**
 * Evaluates whether a user can export another cartoon video right now,
 * checking active paid subscription validity & credits first, then free video quota.
 */
export function evaluateExportEligibility(
  account: Pick<
    UserAccount,
    'planId' | 'freeExportsUsed' | 'paidExportsRemaining' | 'subscriptionExpiresAt'
  > | null,
  config: MonetizationConfig,
  nowMs: number = Date.now()
): ExportEligibility {
  const freeLimit = Math.max(0, config.freeVideoLimit);

  if (!account) {
    return {
      allowed: freeLimit > 0,
      mode: freeLimit > 0 ? 'free' : 'locked',
      remainingFree: freeLimit,
      remainingPaid: 0,
      isExpiredPaid: false,
      activePlanName: 'Free Trial',
    };
  }

  const remainingFree = Math.max(0, freeLimit - account.freeExportsUsed);
  const plan = getPlanById(config, account.planId);
  const hasPaidPlan = account.planId !== 'free';
  const isSubscriptionActive = hasPaidPlan && account.subscriptionExpiresAt > nowMs;
  const isExpiredPaid = hasPaidPlan && account.subscriptionExpiresAt > 0 && account.subscriptionExpiresAt <= nowMs;

  if (isSubscriptionActive) {
    if (account.paidExportsRemaining === -1) {
      return {
        allowed: true,
        mode: 'unlimited',
        remainingFree,
        remainingPaid: -1,
        isExpiredPaid: false,
        activePlanName: plan?.name ?? 'Pro Plan',
      };
    }
    if (account.paidExportsRemaining > 0) {
      return {
        allowed: true,
        mode: 'paid',
        remainingFree,
        remainingPaid: account.paidExportsRemaining,
        isExpiredPaid: false,
        activePlanName: plan?.name ?? 'Paid Plan',
      };
    }
  }

  if (remainingFree > 0) {
    return {
      allowed: true,
      mode: 'free',
      remainingFree,
      remainingPaid: 0,
      isExpiredPaid,
      activePlanName: 'Free Trial',
    };
  }

  return {
    allowed: false,
    mode: 'locked',
    remainingFree: 0,
    remainingPaid: 0,
    isExpiredPaid,
    activePlanName: isExpiredPaid ? `${plan?.name ?? 'Plan'} (Expired)` : 'Free Limit Reached',
  };
}

/**
 * Computes live developer revenue & subscriber KPIs from Firestore orders & users.
 */
export function computeEarningsSummary(
  orders: PaymentOrder[],
  users: UserAccount[],
  nowMs: number = Date.now()
): EarningsSummary {
  const revenueByPlan: Record<PaidPlanId, number> = {
    plan_99: 0,
    plan_199: 0,
    plan_299: 0,
    plan_350: 0,
    plan_849: 0,
  };

  let confirmedRevenueInr = 0;
  let pendingRevenueInr = 0;
  let approvedOrders = 0;
  let pendingOrders = 0;

  for (const order of orders) {
    if (order.status === 'approved') {
      confirmedRevenueInr += order.amountInr;
      approvedOrders += 1;
      if (order.planId in revenueByPlan) {
        revenueByPlan[order.planId] += order.amountInr;
      }
    } else if (order.status === 'pending') {
      pendingRevenueInr += order.amountInr;
      pendingOrders += 1;
    }
  }

  let activeSubscribers = 0;
  let totalVideosExported = 0;
  for (const user of users) {
    totalVideosExported += user.totalExports || 0;
    if (
      user.planId !== 'free' &&
      user.subscriptionExpiresAt > nowMs &&
      (user.paidExportsRemaining === -1 || user.paidExportsRemaining > 0)
    ) {
      activeSubscribers += 1;
    }
  }

  return {
    confirmedRevenueInr,
    pendingRevenueInr,
    approvedOrders,
    pendingOrders,
    activeSubscribers,
    totalUsers: users.length,
    totalVideosExported,
    revenueByPlan,
  };
}

const UTR_PATTERN = /^[a-zA-Z0-9_\-]{4,64}$/;
const UPI_PATTERN = /^[a-zA-Z0-9._\-@]{3,120}$/;
const BANK_ACCOUNT_PATTERN = /^[0-9]{6,24}$/;
const IFSC_PATTERN = /^[A-Z]{4}0[A-Z0-9]{6}$/;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function validateUtrReference(utr: string): { valid: boolean; error?: string; clean: string } {
  const clean = utr.trim();
  if (clean.length < 4) {
    return { valid: false, clean, error: 'Please enter a valid UTR / Transaction ID (minimum 4 characters).' };
  }
  if (clean.length > 64) {
    return { valid: false, clean, error: 'Transaction reference must be 64 characters or fewer.' };
  }
  if (!UTR_PATTERN.test(clean)) {
    return { valid: false, clean, error: 'Use only letters, numbers, hyphens, or underscores in UTR reference.' };
  }
  return { valid: true, clean };
}

export function validateUpiId(upiId: string): boolean {
  const clean = upiId.trim();
  if (!clean) return true; // optional until configured
  return UPI_PATTERN.test(clean) && clean.includes('@');
}

export function validateBankAccountNumber(accountNumber: string): boolean {
  const clean = accountNumber.trim();
  if (!clean) return true;
  return BANK_ACCOUNT_PATTERN.test(clean);
}

export function validateIfscCode(ifsc: string): boolean {
  const clean = ifsc.trim().toUpperCase();
  if (!clean) return true;
  return IFSC_PATTERN.test(clean);
}

export function hasConfiguredBankDetails(config: MonetizationConfig): boolean {
  return Boolean(
    config.bankAccountHolder.trim() &&
      config.bankAccountNumber.trim() &&
      config.bankIfscCode.trim()
  );
}

export function hasConfiguredPayoutAccount(config: MonetizationConfig): boolean {
  return Boolean(
    config.upiId.trim() ||
      hasConfiguredBankDetails(config) ||
      sanitizeExternalPaymentUrl(config.paymentLink)
  );
}

export function validateEmailInput(email: string): boolean {
  const clean = email.trim();
  return clean.length >= 5 && clean.length <= 180 && EMAIL_PATTERN.test(clean);
}

/**
 * Normalizes a 10-digit Indian mobile number (default +91) or full E.164 phone number.
 */
export function normalizeIndianPhoneNumber(raw: string): {
  valid: boolean;
  e164: string;
  error?: string;
} {
  const stripped = raw.replace(/[\s\-()]/g, '').trim();
  if (!stripped) {
    return { valid: false, e164: '', error: 'Please enter your phone number.' };
  }
  if (stripped.startsWith('+')) {
    if (/^\+[1-9][0-9]{7,14}$/.test(stripped)) {
      return { valid: true, e164: stripped };
    }
    return {
      valid: false,
      e164: '',
      error: 'Enter a valid phone number with country code (e.g. +919876543210).',
    };
  }
  const digits = stripped.replace(/^0+/, '');
  if (/^[6-9][0-9]{9}$/.test(digits)) {
    return { valid: true, e164: `+91${digits}` };
  }
  if (/^91[6-9][0-9]{9}$/.test(digits)) {
    return { valid: true, e164: `+${digits}` };
  }
  return {
    valid: false,
    e164: '',
    error: 'Enter a valid 10-digit Indian mobile number (or include country code like +91...).',
  };
}

export function buildUpiPaymentUri(
  upiId: string,
  merchantName: string,
  amountInr: number,
  planName: string
): string | null {
  const cleanUpi = upiId.trim();
  if (!cleanUpi || !UPI_PATTERN.test(cleanUpi)) return null;
  const params = new URLSearchParams({
    pa: cleanUpi,
    pn: merchantName.trim().slice(0, 80) || 'ToonCraft Studio',
    am: String(Math.max(1, Math.round(amountInr))),
    cu: 'INR',
    tn: `ToonCraft ${planName}`.slice(0, 60),
  });
  return `upi://pay?${params.toString()}`;
}

/**
 * Only allows safe https:// external payment links to prevent javascript:/data: injection.
 */
export function sanitizeExternalPaymentUrl(rawUrl: string): string | null {
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

export function formatInr(amount: number): string {
  return `₹${Math.round(amount).toLocaleString('en-IN')}`;
}
