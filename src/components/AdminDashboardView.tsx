import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  ExternalLink,
  Landmark,
  Lock,
  LogIn,
  RefreshCw,
  Save,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  buildUpiPaymentUri,
  computeEarningsSummary,
  formatInr,
  getPlanById,
  hasConfiguredBankDetails,
  hasConfiguredPayoutAccount,
  OWNER_ADMIN_EMAIL,
  sanitizeExternalPaymentUrl,
  validateBankAccountNumber,
  validateIfscCode,
  validateUpiId,
} from '../engine/monetization';
import {
  approvePaymentOrderAdmin,
  fetchAllOrdersAdmin,
  fetchAllUsersAdmin,
  rejectPaymentOrderAdmin,
  saveMonetizationConfig,
  updateUserSubscriptionAdmin,
} from '../firebase/monetizationService';
import type {
  MonetizationConfig,
  PaymentOrder,
  PaymentOrderStatus,
  SubscriptionPlanId,
  UserAccount,
} from '../types/monetization';
import { UpiQrCode } from './UpiQrCode';

type AdminTab = 'payout' | 'orders' | 'users' | 'plans';

export function AdminDashboardView() {
  const { user, isAdmin, config, signInWithGoogle, refreshConfig, refreshAccount } = useAuth();
  const [tab, setTab] = useState<AdminTab>(() =>
    hasConfiguredPayoutAccount(config) ? 'orders' : 'payout'
  );
  const autoTabInitializedRef = useRef(false);
  const [orders, setOrders] = useState<PaymentOrder[]>([]);
  const [users, setUsers] = useState<UserAccount[]>([]);
  const [loading, setLoading] = useState(false);
  const [statusFilter, setStatusFilter] = useState<'all' | PaymentOrderStatus>('pending');
  const [userSearch, setUserSearch] = useState('');
  const [actionBusyId, setActionBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );

  // Editable backend settings draft
  const [draftConfig, setDraftConfig] = useState<MonetizationConfig>(config);
  const [savingSettings, setSavingSettings] = useState(false);

  // Per-user quick plan selection in Users table
  const [planDrafts, setPlanDrafts] = useState<Record<string, SubscriptionPlanId>>({});

  useEffect(() => {
    setDraftConfig(config);
    if (!autoTabInitializedRef.current && hasConfiguredPayoutAccount(config)) {
      autoTabInitializedRef.current = true;
    }
  }, [config]);

  const loadAdminData = useCallback(async () => {
    if (!isAdmin) return;
    setLoading(true);
    setFeedback(null);
    try {
      const [allOrders, allUsers] = await Promise.all([
        fetchAllOrdersAdmin(),
        fetchAllUsersAdmin(),
      ]);
      setOrders(allOrders);
      setUsers(allUsers);
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to load backend records.',
      });
    } finally {
      setLoading(false);
    }
  }, [isAdmin]);

  useEffect(() => {
    void loadAdminData();
  }, [loadAdminData]);

  const summary = useMemo(() => computeEarningsSummary(orders, users), [orders, users]);

  const filteredOrders = useMemo(
    () =>
      statusFilter === 'all'
        ? orders
        : orders.filter((o) => o.status === statusFilter),
    [orders, statusFilter]
  );

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    if (!q) return users;
    return users.filter(
      (u) =>
        u.email.toLowerCase().includes(q) ||
        u.phoneNumber.toLowerCase().includes(q) ||
        u.displayName.toLowerCase().includes(q) ||
        u.planId.toLowerCase().includes(q)
    );
  }, [users, userSearch]);

  const previewUpiUri = useMemo(() => {
    if (!validateUpiId(draftConfig.upiId) || !draftConfig.upiId.trim()) return null;
    return buildUpiPaymentUri(
      draftConfig.upiId,
      draftConfig.merchantName,
      299,
      'Pro Studio'
    );
  }, [draftConfig.upiId, draftConfig.merchantName]);

  const previewHasBank = hasConfiguredBankDetails(draftConfig);
  const previewLink = sanitizeExternalPaymentUrl(draftConfig.paymentLink);

  const handleApproveOrder = async (order: PaymentOrder) => {
    const plan = getPlanById(config, order.planId);
    if (!plan) return;
    setActionBusyId(order.id);
    setFeedback(null);
    try {
      await approvePaymentOrderAdmin(order, plan);
      await Promise.all([loadAdminData(), refreshAccount()]);
      setFeedback({
        type: 'success',
        text: `Approved ${order.userEmail || order.userPhone || order.userName} for ${plan.name} (${formatInr(order.amountInr)}).`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Could not approve order.',
      });
    } finally {
      setActionBusyId(null);
    }
  };

  const handleRejectOrder = async (order: PaymentOrder) => {
    setActionBusyId(order.id);
    setFeedback(null);
    try {
      await rejectPaymentOrderAdmin(order.id, 'Payment reference not matched');
      await loadAdminData();
      setFeedback({
        type: 'success',
        text: `Rejected order ${order.utrReference}.`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Could not reject order.',
      });
    } finally {
      setActionBusyId(null);
    }
  };

  const handleManualUserPlan = async (targetUser: UserAccount) => {
    const chosenPlanId = planDrafts[targetUser.uid] ?? targetUser.planId;
    setActionBusyId(targetUser.uid);
    setFeedback(null);
    try {
      if (chosenPlanId === 'free') {
        await updateUserSubscriptionAdmin(targetUser.uid, 'free', 0, 0, true);
      } else {
        const plan = getPlanById(config, chosenPlanId);
        if (!plan) return;
        await updateUserSubscriptionAdmin(
          targetUser.uid,
          plan.id,
          plan.videoCredits,
          plan.validityDays
        );
      }
      await Promise.all([loadAdminData(), refreshAccount()]);
      setFeedback({
        type: 'success',
        text: `Updated ${targetUser.email || targetUser.phoneNumber || targetUser.displayName} to ${chosenPlanId === 'free' ? 'Free Tier (Reset)' : chosenPlanId}.`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to update user subscription.',
      });
    } finally {
      setActionBusyId(null);
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);

    if (!validateUpiId(draftConfig.upiId)) {
      setFeedback({
        type: 'error',
        text: 'Please enter a valid UPI ID (e.g. yourname@okaxis) or leave it blank.',
      });
      return;
    }

    if (!validateBankAccountNumber(draftConfig.bankAccountNumber)) {
      setFeedback({
        type: 'error',
        text: 'Bank Account Number must be 6 to 24 digits only (no spaces or dashes).',
      });
      return;
    }

    if (!validateIfscCode(draftConfig.bankIfscCode)) {
      setFeedback({
        type: 'error',
        text: 'IFSC Code must be 11 characters in standard Indian format (e.g. SBIN0001234).',
      });
      return;
    }

    if (draftConfig.paymentLink.trim() && !sanitizeExternalPaymentUrl(draftConfig.paymentLink)) {
      setFeedback({
        type: 'error',
        text: 'Payment link must start with https://',
      });
      return;
    }

    setSavingSettings(true);
    try {
      await saveMonetizationConfig(draftConfig);
      await refreshConfig();
      setFeedback({
        type: 'success',
        text: 'Your Bank Account, UPI ID, QR checkout, and subscription plans are now saved live.',
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to save settings.',
      });
    } finally {
      setSavingSettings(false);
    }
  };

  if (!isAdmin) {
    return (
      <main className="flex-1 overflow-y-auto bg-[#090D16] flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-xl bg-[#101624] border border-white/[0.1] p-7 text-center space-y-4">
          <div className="w-11 h-11 rounded-full bg-amber-500/10 border border-amber-500/30 text-amber-400 flex items-center justify-center mx-auto">
            <Lock className="w-5 h-5" aria-hidden="true" />
          </div>
          <div className="space-y-1.5">
            <h1 className="font-display text-lg font-bold text-slate-50">
              Owner Payout & Admin Access
            </h1>
            <p className="text-xs text-slate-400 leading-relaxed">
              Sign in with Google using the app owner email (
              <span className="text-slate-100 font-mono-tabular">{OWNER_ADMIN_EMAIL}</span>) to
              add or update your receiving Bank Account, UPI ID, and verify customer payments.
              {user ? ` Currently signed in as ${user.email || user.phoneNumber}.` : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={() => void signInWithGoogle()}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-semibold transition-colors cursor-pointer"
          >
            <LogIn className="w-4 h-4" aria-hidden="true" />
            <span>Sign In with Google as Owner</span>
          </button>
        </div>
      </main>
    );
  }

  return (
    <main className="flex-1 overflow-y-auto bg-[#090D16] p-5 md:p-8">
      <div className="max-w-6xl mx-auto space-y-6">
        {/* Header */}
        <div className="flex flex-wrap items-end justify-between gap-4 pb-5 border-b border-white/[0.08]">
          <div>
            <h1 className="font-display text-2xl font-bold text-slate-50 tracking-tight">
              Owner Payouts & Studio Console
            </h1>
            <p className="text-xs text-slate-400 mt-1">
              Owner: <span className="text-slate-200 font-mono-tabular">{user?.email}</span> ·
              Receiving account, UPI QR, orders, and creator plans
            </p>
          </div>

          <button
            type="button"
            onClick={() => void loadAdminData()}
            disabled={loading}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-[#161F33] hover:bg-[#1D2942] border border-white/[0.08] text-xs font-semibold text-slate-200 transition-colors cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>Refresh Data</span>
          </button>
        </div>

        {/* 4-Column Earnings & Usage KPI Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="p-4 rounded-xl bg-[#101624] border border-white/[0.08] space-y-1">
            <div className="text-xs text-slate-400">Confirmed Earnings</div>
            <div className="font-display text-2xl font-bold text-emerald-400 font-mono-tabular">
              {formatInr(summary.confirmedRevenueInr)}
            </div>
            <div className="text-[11px] text-slate-500 font-mono-tabular">
              {summary.approvedOrders} approved orders
            </div>
          </div>

          <div className="p-4 rounded-xl bg-[#101624] border border-white/[0.08] space-y-1">
            <div className="text-xs text-slate-400">Pending Verification</div>
            <div className="font-display text-2xl font-bold text-amber-400 font-mono-tabular">
              {formatInr(summary.pendingRevenueInr)}
            </div>
            <div className="text-[11px] text-slate-500 font-mono-tabular">
              {summary.pendingOrders} awaiting review
            </div>
          </div>

          <div className="p-4 rounded-xl bg-[#101624] border border-white/[0.08] space-y-1">
            <div className="text-xs text-slate-400">Active Subscribers</div>
            <div className="font-display text-2xl font-bold text-slate-50 font-mono-tabular">
              {summary.activeSubscribers}
            </div>
            <div className="text-[11px] text-slate-500 font-mono-tabular">
              {summary.totalUsers} registered creators
            </div>
          </div>

          <div className="p-4 rounded-xl bg-[#101624] border border-white/[0.08] space-y-1">
            <div className="text-xs text-slate-400">Videos Exported</div>
            <div className="font-display text-2xl font-bold text-slate-50 font-mono-tabular">
              {summary.totalVideosExported}
            </div>
            <div className="text-[11px] text-slate-500 font-mono-tabular">
              Free quota: {config.freeVideoLimit} / user
            </div>
          </div>
        </div>

        {feedback && (
          <div
            role={feedback.type === 'error' ? 'alert' : 'status'}
            className={`px-4 py-3 rounded-xl border text-xs font-medium flex items-center gap-2 ${
              feedback.type === 'error'
                ? 'bg-rose-500/10 border-rose-500/40 text-rose-300'
                : 'bg-emerald-500/10 border-emerald-500/40 text-emerald-300'
            }`}
          >
            {feedback.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
            ) : (
              <XCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
            )}
            <span>{feedback.text}</span>
          </div>
        )}

        {/* Section Tabs */}
        <div
          role="tablist"
          aria-label="Owner console sections"
          className="flex flex-wrap items-center gap-1 p-1 bg-[#101624] border border-white/[0.08] rounded-lg w-fit"
        >
          {(
            [
              { id: 'payout', label: 'Bank & UPI Account' },
              { id: 'orders', label: `Payment Orders (${summary.pendingOrders})` },
              { id: 'users', label: `Users & Quotas (${users.length})` },
              { id: 'plans', label: 'Pricing Plans' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={tab === item.id}
              onClick={() => setTab(item.id)}
              className={`px-3.5 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                tab === item.id
                  ? 'bg-[#1D2842] text-amber-400'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {/* TAB 1: RECEIVING BANK & UPI ACCOUNT + LIVE CUSTOMER PREVIEW */}
        {tab === 'payout' && (
          <form onSubmit={handleSaveSettings} className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-7 p-6 rounded-xl bg-[#101624] border border-white/[0.08] space-y-5">
              <div className="pb-4 border-b border-white/[0.08]">
                <h2 className="font-display text-base font-bold text-slate-50">
                  Receiving Payment Account Details
                </h2>
                <p className="text-xs text-slate-400 mt-1">
                  Enter your UPI ID, Bank Account, or Payment Link below. Customer payments for
                  ₹99–₹849 subscriptions are routed straight to these details.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="admin-upi-id"
                    className="block text-xs font-medium text-slate-300 mb-1.5"
                  >
                    UPI ID (GPay / PhonePe / Paytm)
                  </label>
                  <input
                    id="admin-upi-id"
                    type="text"
                    maxLength={120}
                    value={draftConfig.upiId}
                    onChange={(e) =>
                      setDraftConfig((c) => ({ ...c, upiId: e.target.value }))
                    }
                    placeholder="e.g. yourname@okaxis"
                    className="w-full px-3 py-2 rounded-lg bg-[#090D16] border border-white/[0.1] text-xs font-mono-tabular text-slate-100 focus:outline-none focus:border-amber-500"
                  />
                </div>

                <div>
                  <label
                    htmlFor="admin-merchant-name"
                    className="block text-xs font-medium text-slate-300 mb-1.5"
                  >
                    Payee / Studio Display Name
                  </label>
                  <input
                    id="admin-merchant-name"
                    type="text"
                    maxLength={80}
                    value={draftConfig.merchantName}
                    onChange={(e) =>
                      setDraftConfig((c) => ({ ...c, merchantName: e.target.value }))
                    }
                    className="w-full px-3 py-2 rounded-lg bg-[#090D16] border border-white/[0.1] text-xs text-slate-100 focus:outline-none focus:border-amber-500"
                  />
                </div>

                <div>
                  <label
                    htmlFor="admin-bank-holder"
                    className="block text-xs font-medium text-slate-300 mb-1.5"
                  >
                    Bank Account Holder Name
                  </label>
                  <input
                    id="admin-bank-holder"
                    type="text"
                    maxLength={100}
                    value={draftConfig.bankAccountHolder}
                    onChange={(e) =>
                      setDraftConfig((c) => ({ ...c, bankAccountHolder: e.target.value }))
                    }
                    placeholder="e.g. Sunita Thakur"
                    className="w-full px-3 py-2 rounded-lg bg-[#090D16] border border-white/[0.1] text-xs text-slate-100 focus:outline-none focus:border-amber-500"
                  />
                </div>

                <div>
                  <label
                    htmlFor="admin-bank-name"
                    className="block text-xs font-medium text-slate-300 mb-1.5"
                  >
                    Bank Name
                  </label>
                  <input
                    id="admin-bank-name"
                    type="text"
                    maxLength={100}
                    value={draftConfig.bankName}
                    onChange={(e) =>
                      setDraftConfig((c) => ({ ...c, bankName: e.target.value }))
                    }
                    placeholder="e.g. State Bank of India"
                    className="w-full px-3 py-2 rounded-lg bg-[#090D16] border border-white/[0.1] text-xs text-slate-100 focus:outline-none focus:border-amber-500"
                  />
                </div>

                <div>
                  <label
                    htmlFor="admin-bank-account"
                    className="block text-xs font-medium text-slate-300 mb-1.5"
                  >
                    Bank Account Number
                  </label>
                  <input
                    id="admin-bank-account"
                    type="text"
                    inputMode="numeric"
                    maxLength={24}
                    value={draftConfig.bankAccountNumber}
                    onChange={(e) =>
                      setDraftConfig((c) => ({
                        ...c,
                        bankAccountNumber: e.target.value.replace(/[^0-9]/g, ''),
                      }))
                    }
                    placeholder="6–24 digits"
                    className="w-full px-3 py-2 rounded-lg bg-[#090D16] border border-white/[0.1] text-xs font-mono-tabular text-slate-100 focus:outline-none focus:border-amber-500"
                  />
                </div>

                <div>
                  <label
                    htmlFor="admin-bank-ifsc"
                    className="block text-xs font-medium text-slate-300 mb-1.5"
                  >
                    IFSC Code
                  </label>
                  <input
                    id="admin-bank-ifsc"
                    type="text"
                    maxLength={11}
                    value={draftConfig.bankIfscCode}
                    onChange={(e) =>
                      setDraftConfig((c) => ({
                        ...c,
                        bankIfscCode: e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''),
                      }))
                    }
                    placeholder="e.g. SBIN0001234"
                    className="w-full px-3 py-2 rounded-lg bg-[#090D16] border border-white/[0.1] text-xs font-mono-tabular text-slate-100 uppercase focus:outline-none focus:border-amber-500"
                  />
                </div>

                <div>
                  <label
                    htmlFor="admin-payment-link"
                    className="block text-xs font-medium text-slate-300 mb-1.5"
                  >
                    Razorpay / Payment Link (Optional)
                  </label>
                  <input
                    id="admin-payment-link"
                    type="url"
                    maxLength={240}
                    value={draftConfig.paymentLink}
                    onChange={(e) =>
                      setDraftConfig((c) => ({ ...c, paymentLink: e.target.value }))
                    }
                    placeholder="https://rzp.io/l/your-payment-page"
                    className="w-full px-3 py-2 rounded-lg bg-[#090D16] border border-white/[0.1] text-xs text-slate-100 focus:outline-none focus:border-amber-500"
                  />
                </div>

                <div>
                  <label
                    htmlFor="admin-support-contact"
                    className="block text-xs font-medium text-slate-300 mb-1.5"
                  >
                    Support Email / WhatsApp
                  </label>
                  <input
                    id="admin-support-contact"
                    type="text"
                    maxLength={120}
                    value={draftConfig.supportContact}
                    onChange={(e) =>
                      setDraftConfig((c) => ({ ...c, supportContact: e.target.value }))
                    }
                    className="w-full px-3 py-2 rounded-lg bg-[#090D16] border border-white/[0.1] text-xs text-slate-100 focus:outline-none focus:border-amber-500"
                  />
                </div>

                <div>
                  <label
                    htmlFor="admin-free-limit"
                    className="block text-xs font-medium text-slate-300 mb-1.5"
                  >
                    Free Video Exports per New User
                  </label>
                  <input
                    id="admin-free-limit"
                    type="number"
                    min={0}
                    max={100}
                    value={draftConfig.freeVideoLimit}
                    onChange={(e) =>
                      setDraftConfig((c) => ({
                        ...c,
                        freeVideoLimit: parseInt(e.target.value, 10) || 0,
                      }))
                    }
                    className="w-full px-3 py-2 rounded-lg bg-[#090D16] border border-white/[0.1] text-xs font-mono-tabular text-slate-100 focus:outline-none focus:border-amber-500"
                  />
                </div>
              </div>

              <div className="pt-4 border-t border-white/[0.08] flex items-center justify-end">
                <button
                  type="submit"
                  disabled={savingSettings}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-slate-950 text-xs font-semibold transition-colors cursor-pointer"
                >
                  <Save className="w-4 h-4" aria-hidden="true" />
                  <span>{savingSettings ? 'Saving Account...' : 'Save Payout Account'}</span>
                </button>
              </div>
            </div>

            {/* Live Customer Checkout Preview */}
            <div className="lg:col-span-5 p-6 rounded-xl bg-[#101624] border border-white/[0.08] space-y-4">
              <div className="pb-3 border-b border-white/[0.08] flex items-center justify-between gap-2">
                <div>
                  <h2 className="font-display text-sm font-bold text-slate-50">
                    Live Customer Checkout Preview
                  </h2>
                  <p className="text-[11px] text-slate-400">
                    Sample ₹299 Pro Studio checkout shown to buyers
                  </p>
                </div>
                <ShieldCheck className="w-4 h-4 text-amber-400 shrink-0" aria-hidden="true" />
              </div>

              {previewUpiUri ? (
                <div className="flex flex-col items-center gap-2 py-2">
                  <UpiQrCode
                    value={previewUpiUri}
                    size={136}
                    label={`Pay ₹299 to ${draftConfig.merchantName || 'ToonCraft Studio'}`}
                  />
                  <div className="text-xs font-mono-tabular text-slate-200">{draftConfig.upiId}</div>
                </div>
              ) : (
                <div className="py-6 text-center space-y-1.5 border-b border-white/[0.08]">
                  <Landmark className="w-6 h-6 text-slate-500 mx-auto" aria-hidden="true" />
                  <p className="text-xs text-slate-300 font-medium">
                    Enter your UPI ID on the left to preview a live scannable QR code.
                  </p>
                </div>
              )}

              {previewHasBank && (
                <div className="pt-3 border-t border-white/[0.08] space-y-1.5 text-xs">
                  <div className="text-[11px] font-semibold text-slate-300">
                    Bank Transfer Summary
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-400">Holder</span>
                    <span className="text-slate-100 font-medium">{draftConfig.bankAccountHolder}</span>
                  </div>
                  {draftConfig.bankName && (
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-400">Bank</span>
                      <span className="text-slate-200">{draftConfig.bankName}</span>
                    </div>
                  )}
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-400">Account No.</span>
                    <span className="font-mono-tabular text-slate-100">
                      {draftConfig.bankAccountNumber}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-400">IFSC</span>
                    <span className="font-mono-tabular text-slate-100">
                      {draftConfig.bankIfscCode}
                    </span>
                  </div>
                </div>
              )}

              {previewLink && (
                <div className="pt-3 border-t border-white/[0.08] flex items-center justify-between text-xs">
                  <span className="text-slate-400">External Payment Link</span>
                  <span className="inline-flex items-center gap-1 text-amber-400 font-medium">
                    <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Active</span>
                  </span>
                </div>
              )}

              <div className="pt-3 border-t border-white/[0.08] text-[11px] text-slate-400 flex flex-wrap gap-2">
                <span>
                  UPI: {previewUpiUri ? 'Ready' : 'Not set'}
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  Bank: {previewHasBank ? 'Ready' : 'Incomplete'}
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  Link: {previewLink ? 'Active' : 'None'}
                </span>
              </div>
            </div>
          </form>
        )}

        {/* TAB 2: PAYMENT ORDERS */}
        {tab === 'orders' && (
          <section className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-1 p-1 bg-[#101624] border border-white/[0.08] rounded-lg">
                {(['pending', 'approved', 'rejected', 'all'] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setStatusFilter(st)}
                    className={`px-3 py-1 rounded text-xs font-medium capitalize transition-colors cursor-pointer ${
                      statusFilter === st
                        ? 'bg-[#1D2842] text-slate-50'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {st}
                  </button>
                ))}
              </div>
              <div className="text-xs text-slate-400 font-mono-tabular">
                Showing {filteredOrders.length} orders
              </div>
            </div>

            {filteredOrders.length === 0 ? (
              <div className="p-8 rounded-xl bg-[#101624] border border-white/[0.08] text-center space-y-1">
                <p className="text-sm font-semibold text-slate-200">No {statusFilter} orders</p>
                <p className="text-xs text-slate-400">
                  When creators submit UPI or bank transfer references for ₹99–₹849 plans, they
                  appear here for 1-click verification and activation.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-white/[0.08] bg-[#101624]">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-white/[0.08] text-slate-400">
                      <th className="py-3 px-4 font-semibold">Creator</th>
                      <th className="py-3 px-4 font-semibold">Plan</th>
                      <th className="py-3 px-4 font-semibold text-right">Amount</th>
                      <th className="py-3 px-4 font-semibold">UTR / Ref</th>
                      <th className="py-3 px-4 font-semibold">Status</th>
                      <th className="py-3 px-4 font-semibold text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.06]">
                    {filteredOrders.map((ord) => (
                      <tr key={ord.id} className="hover:bg-white/[0.02]">
                        <td className="py-3 px-4">
                          <div className="font-semibold text-slate-100">{ord.userName}</div>
                          <div className="text-[11px] text-slate-400 font-mono-tabular">
                            {ord.userEmail || ord.userPhone}
                          </div>
                        </td>
                        <td className="py-3 px-4 text-slate-200">{ord.planName}</td>
                        <td className="py-3 px-4 text-right font-mono-tabular font-semibold text-slate-100">
                          {formatInr(ord.amountInr)}
                        </td>
                        <td className="py-3 px-4 font-mono-tabular text-amber-300">
                          {ord.utrReference}
                        </td>
                        <td className="py-3 px-4">
                          <span
                            className={`font-semibold capitalize ${
                              ord.status === 'approved'
                                ? 'text-emerald-400'
                                : ord.status === 'rejected'
                                  ? 'text-rose-400'
                                  : 'text-amber-400'
                            }`}
                          >
                            {ord.status}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right">
                          {ord.status === 'pending' ? (
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                disabled={actionBusyId === ord.id}
                                onClick={() => void handleApproveOrder(ord)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>Approve</span>
                              </button>
                              <button
                                type="button"
                                disabled={actionBusyId === ord.id}
                                onClick={() => void handleRejectOrder(ord)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-rose-600/20 hover:bg-rose-600/35 border border-rose-500/40 text-rose-300 text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50"
                              >
                                <XCircle className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>Reject</span>
                              </button>
                            </div>
                          ) : (
                            <span className="text-[11px] text-slate-500 font-mono-tabular">
                              {new Date(ord.updatedAtMs).toLocaleDateString()}
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}

        {/* TAB 3: USERS & QUOTAS */}
        {tab === 'users' && (
          <section className="space-y-4">
            <div className="flex items-center justify-between gap-3">
              <input
                type="search"
                aria-label="Search registered users"
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
                placeholder="Search by email, phone, name, or plan..."
                className="w-full max-w-sm px-3 py-2 rounded-lg bg-[#101624] border border-white/[0.1] text-xs text-slate-100 focus:outline-none focus:border-amber-500"
              />
              <span className="text-xs text-slate-400 font-mono-tabular">
                {filteredUsers.length} users
              </span>
            </div>

            <div className="overflow-x-auto rounded-xl border border-white/[0.08] bg-[#101624]">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-white/[0.08] text-slate-400">
                    <th className="py-3 px-4 font-semibold">Creator</th>
                    <th className="py-3 px-4 font-semibold">Current Plan</th>
                    <th className="py-3 px-4 font-semibold text-right">Free Used</th>
                    <th className="py-3 px-4 font-semibold text-right">Paid Left</th>
                    <th className="py-3 px-4 font-semibold text-right">Total Exports</th>
                    <th className="py-3 px-4 font-semibold text-right">Grant / Change Plan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06]">
                  {filteredUsers.map((u) => {
                    const selected = planDrafts[u.uid] ?? u.planId;
                    return (
                      <tr key={u.uid} className="hover:bg-white/[0.02]">
                        <td className="py-3 px-4">
                          <div className="font-semibold text-slate-100">{u.displayName}</div>
                          <div className="text-[11px] text-slate-400 font-mono-tabular">
                            {u.email || u.phoneNumber}
                          </div>
                        </td>
                        <td className="py-3 px-4 font-mono-tabular text-slate-200">{u.planId}</td>
                        <td className="py-3 px-4 text-right font-mono-tabular text-slate-300">
                          {u.freeExportsUsed} / {config.freeVideoLimit}
                        </td>
                        <td className="py-3 px-4 text-right font-mono-tabular text-amber-300">
                          {u.paidExportsRemaining === -1 ? 'Unlimited' : u.paidExportsRemaining}
                        </td>
                        <td className="py-3 px-4 text-right font-mono-tabular text-slate-200">
                          {u.totalExports}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <div className="inline-flex items-center gap-2">
                            <select
                              aria-label={`Select plan for ${u.email || u.phoneNumber || u.displayName}`}
                              value={selected}
                              onChange={(e) =>
                                setPlanDrafts((prev) => ({
                                  ...prev,
                                  [u.uid]: e.target.value as SubscriptionPlanId,
                                }))
                              }
                              className="px-2 py-1.5 rounded bg-[#090D16] border border-white/[0.1] text-xs text-slate-100"
                            >
                              <option value="free">Free (Reset)</option>
                              {config.plans.map((p) => (
                                <option key={p.id} value={p.id}>
                                  {p.name} ({formatInr(p.priceInr)})
                                </option>
                              ))}
                            </select>
                            <button
                              type="button"
                              disabled={actionBusyId === u.uid}
                              onClick={() => void handleManualUserPlan(u)}
                              className="px-2.5 py-1.5 rounded bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-xs cursor-pointer disabled:opacity-50"
                            >
                              Apply
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {/* TAB 4: PRICING PLANS MATRIX */}
        {tab === 'plans' && (
          <form onSubmit={handleSaveSettings} className="p-6 rounded-xl bg-[#101624] border border-white/[0.08] space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-white/[0.08]">
              <h2 className="font-display text-sm font-bold text-slate-100">
                Subscription Plan Matrix (INR ₹)
              </h2>
              <span className="text-[11px] text-slate-400">
                Set Video Credits to -1 for Unlimited exports
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-white/[0.08] text-slate-400">
                    <th className="py-2 px-3 font-semibold">Plan Name</th>
                    <th className="py-2 px-3 font-semibold">Price (₹)</th>
                    <th className="py-2 px-3 font-semibold">Video Credits</th>
                    <th className="py-2 px-3 font-semibold">Validity (Days)</th>
                    <th className="py-2 px-3 font-semibold">Max Quality</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06]">
                  {draftConfig.plans.map((plan, idx) => (
                    <tr key={plan.id}>
                      <td className="py-2.5 px-3">
                        <input
                          type="text"
                          aria-label={`Plan ${idx + 1} name`}
                          value={plan.name}
                          onChange={(e) => {
                            const val = e.target.value;
                            setDraftConfig((c) => ({
                              ...c,
                              plans: c.plans.map((p, i) =>
                                i === idx ? { ...p, name: val } : p
                              ),
                            }));
                          }}
                          className="w-36 px-2.5 py-1.5 rounded bg-[#090D16] border border-white/[0.1] text-slate-100"
                        />
                      </td>
                      <td className="py-2.5 px-3">
                        <input
                          type="number"
                          aria-label={`Plan ${idx + 1} price INR`}
                          min={1}
                          value={plan.priceInr}
                          onChange={(e) => {
                            const val = parseInt(e.target.value, 10) || 1;
                            setDraftConfig((c) => ({
                              ...c,
                              plans: c.plans.map((p, i) =>
                                i === idx ? { ...p, priceInr: val } : p
                              ),
                            }));
                          }}
                          className="w-24 px-2.5 py-1.5 rounded bg-[#090D16] border border-white/[0.1] font-mono-tabular text-slate-100"
                        />
                      </td>
                      <td className="py-2.5 px-3">
                        <input
                          type="number"
                          aria-label={`Plan ${idx + 1} credits`}
                          min={-1}
                          value={plan.videoCredits}
                          onChange={(e) => {
                            const val = parseInt(e.target.value, 10);
                            setDraftConfig((c) => ({
                              ...c,
                              plans: c.plans.map((p, i) =>
                                i === idx
                                  ? { ...p, videoCredits: Number.isNaN(val) ? -1 : val }
                                  : p
                              ),
                            }));
                          }}
                          className="w-24 px-2.5 py-1.5 rounded bg-[#090D16] border border-white/[0.1] font-mono-tabular text-slate-100"
                        />
                      </td>
                      <td className="py-2.5 px-3">
                        <input
                          type="number"
                          aria-label={`Plan ${idx + 1} validity days`}
                          min={1}
                          value={plan.validityDays}
                          onChange={(e) => {
                            const val = parseInt(e.target.value, 10) || 30;
                            setDraftConfig((c) => ({
                              ...c,
                              plans: c.plans.map((p, i) =>
                                i === idx ? { ...p, validityDays: val } : p
                              ),
                            }));
                          }}
                          className="w-24 px-2.5 py-1.5 rounded bg-[#090D16] border border-white/[0.1] font-mono-tabular text-slate-100"
                        />
                      </td>
                      <td className="py-2.5 px-3">
                        <select
                          aria-label={`Plan ${idx + 1} quality`}
                          value={plan.maxResolution}
                          onChange={(e) => {
                            const val = e.target.value as '720p' | '1080p';
                            setDraftConfig((c) => ({
                              ...c,
                              plans: c.plans.map((p, i) =>
                                i === idx ? { ...p, maxResolution: val } : p
                              ),
                            }));
                          }}
                          className="px-2.5 py-1.5 rounded bg-[#090D16] border border-white/[0.1] text-slate-100"
                        >
                          <option value="720p">720p HD</option>
                          <option value="1080p">1080p Full HD</option>
                        </select>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="submit"
                disabled={savingSettings}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-slate-950 text-xs font-semibold transition-colors cursor-pointer"
              >
                <Save className="w-4 h-4" aria-hidden="true" />
                <span>{savingSettings ? 'Saving...' : 'Save Pricing Matrix'}</span>
              </button>
            </div>
          </form>
        )}
      </div>
    </main>
  );
}
