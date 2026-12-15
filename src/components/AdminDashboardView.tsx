import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Lock,
  LogIn,
  RefreshCw,
  Save,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  computeEarningsSummary,
  formatInr,
  getPlanById,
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

type AdminTab = 'orders' | 'users' | 'settings';

export function AdminDashboardView() {
  const { user, isAdmin, config, signInWithGoogle, refreshConfig, refreshAccount } = useAuth();
  const [tab, setTab] = useState<AdminTab>('orders');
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
        text: 'Backend monetization settings, Bank/UPI receiving account, and pricing plans saved live.',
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
      <main className="flex-1 overflow-y-auto bg-[#0B1120] flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-xl bg-[#11192B] border border-slate-800 p-6 text-center space-y-4">
          <div className="w-11 h-11 rounded-full bg-amber-500/10 border border-amber-500/30 text-amber-400 flex items-center justify-center mx-auto">
            <Lock className="w-5 h-5" aria-hidden="true" />
          </div>
          <div className="space-y-1">
            <h1 className="font-display text-lg font-bold text-slate-50">
              Developer Backend Access Only
            </h1>
            <p className="text-xs text-slate-400 leading-relaxed">
              This panel is locked strictly to the verified app owner account (
              <span className="text-slate-200 font-mono-tabular">{OWNER_ADMIN_EMAIL}</span>).
              {user ? ` Currently signed in as ${user.email || user.phoneNumber}.` : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={() => void signInWithGoogle()}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-semibold transition-colors cursor-pointer"
          >
            <LogIn className="w-4 h-4" aria-hidden="true" />
            <span>Sign In as Owner</span>
          </button>
        </div>
      </main>
    );
  }

  return (
    <main className="flex-1 overflow-y-auto bg-[#0B1120] p-5 md:p-8">
      <div className="max-w-6xl mx-auto space-y-6">
        {/* Header */}
        <div className="flex flex-wrap items-end justify-between gap-4 pb-5 border-b border-slate-800">
          <div>
            <h1 className="font-display text-2xl font-bold text-slate-50 tracking-tight">
              Backend Developer Console
            </h1>
            <p className="text-xs text-slate-400 mt-1">
              Owner: <span className="text-slate-200 font-mono-tabular">{user?.email}</span> ·
              Full control over free limits, INR plans, UPI payouts, and earnings
            </p>
          </div>

          <button
            type="button"
            onClick={() => void loadAdminData()}
            disabled={loading}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-[#162036] hover:bg-slate-800 border border-slate-700 text-xs font-semibold text-slate-200 transition-colors cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>Refresh Data</span>
          </button>
        </div>

        {/* 4-Column Earnings & Usage KPI Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="p-4 rounded-xl bg-[#11192B] border border-slate-800 space-y-1">
            <div className="text-xs text-slate-400">Confirmed Earnings</div>
            <div className="font-display text-2xl font-bold text-emerald-400 font-mono-tabular">
              {formatInr(summary.confirmedRevenueInr)}
            </div>
            <div className="text-[11px] text-slate-500 font-mono-tabular">
              {summary.approvedOrders} approved orders
            </div>
          </div>

          <div className="p-4 rounded-xl bg-[#11192B] border border-slate-800 space-y-1">
            <div className="text-xs text-slate-400">Pending Verification</div>
            <div className="font-display text-2xl font-bold text-amber-400 font-mono-tabular">
              {formatInr(summary.pendingRevenueInr)}
            </div>
            <div className="text-[11px] text-slate-500 font-mono-tabular">
              {summary.pendingOrders} awaiting review
            </div>
          </div>

          <div className="p-4 rounded-xl bg-[#11192B] border border-slate-800 space-y-1">
            <div className="text-xs text-slate-400">Active Subscribers</div>
            <div className="font-display text-2xl font-bold text-slate-50 font-mono-tabular">
              {summary.activeSubscribers}
            </div>
            <div className="text-[11px] text-slate-500 font-mono-tabular">
              {summary.totalUsers} registered creators
            </div>
          </div>

          <div className="p-4 rounded-xl bg-[#11192B] border border-slate-800 space-y-1">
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
            className={`px-4 py-3 rounded-xl border text-xs font-medium ${
              feedback.type === 'error'
                ? 'bg-rose-500/10 border-rose-500/40 text-rose-300'
                : 'bg-emerald-500/10 border-emerald-500/40 text-emerald-300'
            }`}
          >
            {feedback.text}
          </div>
        )}

        {/* Section Tabs */}
        <div
          role="tablist"
          aria-label="Developer backend sections"
          className="flex items-center gap-1 p-1 bg-[#11192B] border border-slate-800 rounded-lg w-fit"
        >
          {(
            [
              { id: 'orders', label: `Payment Orders (${summary.pendingOrders})` },
              { id: 'users', label: `Users & Quotas (${users.length})` },
              { id: 'settings', label: 'Plans & UPI Payout' },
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
                  ? 'bg-slate-800 text-amber-400'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {/* TAB 1: PAYMENT ORDERS */}
        {tab === 'orders' && (
          <section className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-1 p-1 bg-[#11192B] border border-slate-800 rounded-lg">
                {(['pending', 'approved', 'rejected', 'all'] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setStatusFilter(st)}
                    className={`px-3 py-1 rounded text-xs font-medium capitalize transition-colors cursor-pointer ${
                      statusFilter === st
                        ? 'bg-slate-800 text-slate-50'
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
              <div className="p-8 rounded-xl bg-[#11192B] border border-slate-800 text-center space-y-1">
                <p className="text-sm font-semibold text-slate-200">No {statusFilter} orders</p>
                <p className="text-xs text-slate-400">
                  When creators submit UPI or payment references for ₹99–₹849 plans, they appear
                  here for 1-click verification and activation.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-slate-800 bg-[#11192B]">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-800 text-slate-400">
                      <th className="py-3 px-4 font-semibold">Creator</th>
                      <th className="py-3 px-4 font-semibold">Plan</th>
                      <th className="py-3 px-4 font-semibold text-right">Amount</th>
                      <th className="py-3 px-4 font-semibold">UTR / Ref</th>
                      <th className="py-3 px-4 font-semibold">Status</th>
                      <th className="py-3 px-4 font-semibold text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70">
                    {filteredOrders.map((ord) => (
                      <tr key={ord.id} className="hover:bg-slate-800/30">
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

        {/* TAB 2: USERS & QUOTAS */}
        {tab === 'users' && (
          <section className="space-y-4">
            <div className="flex items-center justify-between gap-3">
              <input
                type="search"
                aria-label="Search registered users"
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
                placeholder="Search by email, phone, name, or plan..."
                className="w-full max-w-sm px-3 py-2 rounded-lg bg-[#11192B] border border-slate-700 text-xs text-slate-100 focus:outline-none focus:border-amber-500"
              />
              <span className="text-xs text-slate-400 font-mono-tabular">
                {filteredUsers.length} users
              </span>
            </div>

            <div className="overflow-x-auto rounded-xl border border-slate-800 bg-[#11192B]">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-800 text-slate-400">
                    <th className="py-3 px-4 font-semibold">Creator</th>
                    <th className="py-3 px-4 font-semibold">Current Plan</th>
                    <th className="py-3 px-4 font-semibold text-right">Free Used</th>
                    <th className="py-3 px-4 font-semibold text-right">Paid Left</th>
                    <th className="py-3 px-4 font-semibold text-right">Total Exports</th>
                    <th className="py-3 px-4 font-semibold text-right">Grant / Change Plan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {filteredUsers.map((u) => {
                    const selected = planDrafts[u.uid] ?? u.planId;
                    return (
                      <tr key={u.uid} className="hover:bg-slate-800/30">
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
                              className="px-2 py-1.5 rounded bg-[#0B1120] border border-slate-700 text-xs text-slate-100"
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

        {/* TAB 3: PLANS & UPI PAYOUT SETTINGS */}
        {tab === 'settings' && (
          <form onSubmit={handleSaveSettings} className="space-y-6">
            <div className="p-5 rounded-xl bg-[#11192B] border border-slate-800 space-y-4">
              <div>
                <h2 className="font-display text-sm font-bold text-slate-100">
                  Receiving Payment Account (UPI & Bank Details)
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  Payments from ₹99–₹849 subscriptions are sent directly to the UPI ID, Bank
                  Account, or Payment Link you save below.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                <div>
                  <label
                    htmlFor="admin-free-limit"
                    className="block text-xs font-medium text-slate-300 mb-1"
                  >
                    Free Video Exports per User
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
                    className="w-full px-3 py-2 rounded-lg bg-[#0B1120] border border-slate-700 text-xs font-mono-tabular text-slate-100"
                  />
                </div>

                <div>
                  <label
                    htmlFor="admin-upi-id"
                    className="block text-xs font-medium text-slate-300 mb-1"
                  >
                    Your UPI ID (GPay / PhonePe / Paytm)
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
                    className="w-full px-3 py-2 rounded-lg bg-[#0B1120] border border-slate-700 text-xs font-mono-tabular text-slate-100"
                  />
                </div>

                <div>
                  <label
                    htmlFor="admin-merchant-name"
                    className="block text-xs font-medium text-slate-300 mb-1"
                  >
                    Payee / Studio Name
                  </label>
                  <input
                    id="admin-merchant-name"
                    type="text"
                    maxLength={80}
                    value={draftConfig.merchantName}
                    onChange={(e) =>
                      setDraftConfig((c) => ({ ...c, merchantName: e.target.value }))
                    }
                    className="w-full px-3 py-2 rounded-lg bg-[#0B1120] border border-slate-700 text-xs text-slate-100"
                  />
                </div>

                <div>
                  <label
                    htmlFor="admin-bank-holder"
                    className="block text-xs font-medium text-slate-300 mb-1"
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
                    className="w-full px-3 py-2 rounded-lg bg-[#0B1120] border border-slate-700 text-xs text-slate-100"
                  />
                </div>

                <div>
                  <label
                    htmlFor="admin-bank-name"
                    className="block text-xs font-medium text-slate-300 mb-1"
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
                    className="w-full px-3 py-2 rounded-lg bg-[#0B1120] border border-slate-700 text-xs text-slate-100"
                  />
                </div>

                <div>
                  <label
                    htmlFor="admin-bank-account"
                    className="block text-xs font-medium text-slate-300 mb-1"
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
                    placeholder="e.g. 384910293847"
                    className="w-full px-3 py-2 rounded-lg bg-[#0B1120] border border-slate-700 text-xs font-mono-tabular text-slate-100"
                  />
                </div>

                <div>
                  <label
                    htmlFor="admin-bank-ifsc"
                    className="block text-xs font-medium text-slate-300 mb-1"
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
                    className="w-full px-3 py-2 rounded-lg bg-[#0B1120] border border-slate-700 text-xs font-mono-tabular text-slate-100 uppercase"
                  />
                </div>

                <div>
                  <label
                    htmlFor="admin-payment-link"
                    className="block text-xs font-medium text-slate-300 mb-1"
                  >
                    Optional Razorpay / Payment Link (https://...)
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
                    className="w-full px-3 py-2 rounded-lg bg-[#0B1120] border border-slate-700 text-xs text-slate-100"
                  />
                </div>

                <div>
                  <label
                    htmlFor="admin-support-contact"
                    className="block text-xs font-medium text-slate-300 mb-1"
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
                    className="w-full px-3 py-2 rounded-lg bg-[#0B1120] border border-slate-700 text-xs text-slate-100"
                  />
                </div>
              </div>
            </div>

            <div className="p-5 rounded-xl bg-[#11192B] border border-slate-800 space-y-4">
              <div className="flex items-center justify-between">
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
                    <tr className="border-b border-slate-800 text-slate-400">
                      <th className="py-2 px-3 font-semibold">Plan Name</th>
                      <th className="py-2 px-3 font-semibold">Price (₹)</th>
                      <th className="py-2 px-3 font-semibold">Video Credits</th>
                      <th className="py-2 px-3 font-semibold">Validity (Days)</th>
                      <th className="py-2 px-3 font-semibold">Max Quality</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70">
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
                            className="w-36 px-2.5 py-1.5 rounded bg-[#0B1120] border border-slate-700 text-slate-100"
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
                            className="w-24 px-2.5 py-1.5 rounded bg-[#0B1120] border border-slate-700 font-mono-tabular text-slate-100"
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
                            className="w-24 px-2.5 py-1.5 rounded bg-[#0B1120] border border-slate-700 font-mono-tabular text-slate-100"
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
                            className="w-24 px-2.5 py-1.5 rounded bg-[#0B1120] border border-slate-700 font-mono-tabular text-slate-100"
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
                            className="px-2.5 py-1.5 rounded bg-[#0B1120] border border-slate-700 text-slate-100"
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
                  <span>{savingSettings ? 'Saving...' : 'Save Backend Settings'}</span>
                </button>
              </div>
            </div>
          </form>
        )}
      </div>
    </main>
  );
}
