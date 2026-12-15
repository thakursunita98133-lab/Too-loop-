export type PaidPlanId = 'plan_99' | 'plan_199' | 'plan_299' | 'plan_350' | 'plan_849';
export type SubscriptionPlanId = 'free' | PaidPlanId;
export type PaymentMethod = 'upi' | 'bank_transfer' | 'payment_link';

export interface SubscriptionPlan {
  id: PaidPlanId;
  name: string;
  priceInr: number;
  /** Number of video exports included (-1 means unlimited during validity period) */
  videoCredits: number;
  validityDays: number;
  maxResolution: '720p' | '1080p';
  highlight?: boolean;
  tagline: string;
  perks: string[];
}

export interface MonetizationConfig {
  freeVideoLimit: number;
  upiId: string;
  merchantName: string;
  bankAccountHolder: string;
  bankName: string;
  bankAccountNumber: string;
  bankIfscCode: string;
  paymentLink: string;
  supportContact: string;
  plans: SubscriptionPlan[];
  updatedAt?: unknown;
}

export interface UserAccount {
  uid: string;
  email: string;
  phoneNumber: string;
  displayName: string;
  planId: SubscriptionPlanId;
  freeExportsUsed: number;
  /** -1 means unlimited exports until subscriptionExpiresAt */
  paidExportsRemaining: number;
  totalExports: number;
  /** Epoch ms; 0 means no active paid subscription */
  subscriptionExpiresAt: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type PaymentOrderStatus = 'pending' | 'approved' | 'rejected';

export interface PaymentOrder {
  id: string;
  uid: string;
  userEmail: string;
  userPhone: string;
  userName: string;
  planId: PaidPlanId;
  planName: string;
  amountInr: number;
  utrReference: string;
  paymentMethod: PaymentMethod;
  status: PaymentOrderStatus;
  adminNote: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface ExportEligibility {
  allowed: boolean;
  mode: 'free' | 'paid' | 'unlimited' | 'locked';
  remainingFree: number;
  remainingPaid: number;
  isExpiredPaid: boolean;
  activePlanName: string;
}

export interface EarningsSummary {
  confirmedRevenueInr: number;
  pendingRevenueInr: number;
  approvedOrders: number;
  pendingOrders: number;
  activeSubscribers: number;
  totalUsers: number;
  totalVideosExported: number;
  revenueByPlan: Record<PaidPlanId, number>;
}
