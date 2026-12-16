import { useState } from 'react';
import {
  Building2,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Landmark,
  LogIn,
  LogOut,
  QrCode,
  ShieldCheck,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  buildUpiPaymentUri,
  formatInr,
  hasConfiguredBankDetails,
  hasConfiguredPayoutAccount,
  sanitizeExternalPaymentUrl,
  validateUtrReference,
} from '../engine/monetization';
import { submitPaymentOrder } from '../firebase/monetizationService';
import type { PaymentMethod, SubscriptionPlan } from '../types/monetization';
import { UpiQrCode } from './UpiQrCode';

interface PlansViewProps {
  onOpenAdmin?: () => void;
}

export function PlansView({ onOpenAdmin }: PlansViewProps) {
  const {
    user,
    account,
    isAdmin,
    config,
    eligibility,
    userOrders,
    authError,
    openAuthModal,
    signOutUser,
    refreshAccount,
  } = useAuth();

  const [selectedPlan, setSelectedPlan] = useState<SubscriptionPlan | null>(null);
  const [utrInput, setUtrInput] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('upi');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitSuccess, setSubmitSuccess] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const safePaymentLink = sanitizeExternalPaymentUrl(config.paymentLink);
  const hasBankAccount = hasConfiguredBankDetails(config);
  const payoutReady = hasConfiguredPayoutAccount(config);

  const handleCopyText = async (key: string, value: string) => {
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 1800);
    } catch {
      // Ignore clipboard restriction
    }
  };

  const handleSubmitOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPlan || !user) return;
    setSubmitError(null);
    setSubmitSuccess(null);

    const check = validateUtrReference(utrInput);
    if (!check.valid) {
      setSubmitError(check.error || 'Invalid UTR reference.');
      return;
    }

    setSubmitting(true);
    try {
      await submitPaymentOrder(user, selectedPlan, check.clean, paymentMethod);
      await refreshAccount();
      setSubmitSuccess(
        `Payment reference ${check.clean} submitted for ${selectedPlan.name} (${formatInr(
          selectedPlan.priceInr
        )}). Your subscription activates once verified.`
      );
      setUtrInput('');
      setSelectedPlan(null);
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Could not submit order.');
    } finally {
      setSubmitting(false);
    }
  };

  const upiDeepLink =
    selectedPlan && config.upiId
      ? buildUpiPaymentUri(
          config.upiId,
          config.merchantName,
          selectedPlan.priceInr,
          selectedPlan.name
        )
      : null;

  return (
    <main className="flex-1 overflow-y-auto bg-[#090D16] p-5 md:p-10">
      <div className="max-w-6xl mx-auto space-y-8">
        {/* Header & Account Quota Strip */}
        <div className="flex flex-wrap items-end justify-between gap-4 pb-6 border-b border-white/[0.08]">
          <div className="space-y-1.5">
            <h1 className="font-display text-2xl md:text-3xl font-bold text-slate-50 tracking-tight text-balance">
              Creator Subscription Plans
            </h1>
            <p className="text-sm text-slate-400 max-w-2xl">
              Every creator gets{' '}
              <span className="text-slate-100 font-semibold tabular-nums">
                {config.freeVideoLimit} free cartoon video exports
              </span>{' '}
              with no duration limit. Upgrade anytime via UPI QR or Bank Transfer.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {onOpenAdmin && (
              <button
                type="button"
                data-testid="owner-payout-setup-btn"
                onClick={onOpenAdmin}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  isAdmin
                    ? 'bg-amber-500/15 border-amber-500/40 text-amber-300 hover:bg-amber-500/25'
                    : 'bg-[#101624] border-white/[0.1] text-slate-200 hover:border-amber-500/50'
                }`}
              >
                <Landmark className="w-3.5 h-3.5 text-amber-400" aria-hidden="true" />
                <span>{isAdmin ? 'Payout Account & Admin' : 'Owner Bank & UPI Setup'}</span>
              </button>
            )}

            {user ? (
              <>
                <div className="text-right px-2">
                  <div className="text-xs font-semibold text-slate-100">
                    {account?.displayName || user.email || user.phoneNumber || 'Creator'}
                  </div>
                  <div className="text-xs text-slate-400 font-mono-tabular">
                    {eligibility.activePlanName} ·{' '}
                    {eligibility.mode === 'unlimited'
                      ? 'Unlimited exports'
                      : eligibility.mode === 'paid'
                        ? `${eligibility.remainingPaid} paid left`
                        : `${eligibility.remainingFree} of ${config.freeVideoLimit} free left`}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void signOutUser()}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#161F33] hover:bg-[#1D2942] border border-white/[0.08] text-xs font-semibold text-slate-200 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Sign Out</span>
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={openAuthModal}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
              >
                <LogIn className="w-4 h-4" aria-hidden="true" />
                <span>Sign In / Sign Up</span>
              </button>
            )}
          </div>
        </div>

        {/* Owner Quick Reminder Banner when Payout Account isn't configured yet */}
        {!payoutReady && onOpenAdmin && isAdmin && (
          <div className="p-4 rounded-xl bg-[#101624] border border-amber-500/40 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <ShieldCheck className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" aria-hidden="true" />
              <div className="space-y-0.5">
                <p className="text-xs font-semibold text-slate-100">
                  Add your receiving UPI ID or Bank Account so customers can pay you directly
                </p>
                <p className="text-xs text-slate-400">
                  Once saved, your live UPI QR code and Bank Transfer details appear automatically on
                  every plan checkout.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onOpenAdmin}
              className="px-3.5 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer"
            >
              Add Bank / UPI Now
            </button>
          </div>
        )}

        {authError && (
          <p role="alert" className="text-xs font-medium text-rose-400">
            {authError}
          </p>
        )}

        {submitSuccess && (
          <div
            role="status"
            className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/40 text-emerald-300 text-xs font-medium flex items-center gap-2.5"
          >
            <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{submitSuccess}</span>
          </div>
        )}

        {/* 5 INR Subscription Plan Cards */}
        <section aria-label="Subscription plans">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4 items-stretch">
            {config.plans.map((plan) => {
              const isCurrentPlan =
                account?.planId === plan.id && eligibility.mode !== 'locked';
              return (
                <div
                  key={plan.id}
                  data-testid={`plan-card-${plan.priceInr}`}
                  className={`rounded-xl p-5 flex flex-col justify-between border transition-colors ${
                    plan.highlight
                      ? 'bg-[#141D32] border-amber-500'
                      : 'bg-[#101624] border-white/[0.08] hover:border-white/[0.2]'
                  }`}
                >
                  <div className="space-y-4">
                    <div className="space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <h2 className="font-display text-base font-bold text-slate-50">
                          {plan.name}
                        </h2>
                        {plan.highlight && (
                          <span className="text-[11px] font-semibold text-amber-400">
                            Popular
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-400">{plan.tagline}</p>
                    </div>

                    <div className="pt-3 border-t border-white/[0.08]">
                      <div className="flex items-baseline gap-1">
                        <span className="font-display text-3xl font-extrabold text-slate-50 font-mono-tabular">
                          {formatInr(plan.priceInr)}
                        </span>
                        <span className="text-xs text-slate-400 font-mono-tabular">
                          / {plan.validityDays}d
                        </span>
                      </div>
                      <div className="text-xs text-amber-400 font-medium mt-1 font-mono-tabular">
                        {plan.videoCredits === -1
                          ? 'Unlimited exports'
                          : `${plan.videoCredits} video exports`}{' '}
                        · {plan.maxResolution}
                      </div>
                    </div>

                    <ul className="space-y-2 pt-1">
                      {plan.perks.map((perk) => (
                        <li
                          key={perk}
                          className="flex items-start gap-2 text-xs text-slate-300 leading-snug"
                        >
                          <Check
                            className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5"
                            aria-hidden="true"
                          />
                          <span>{perk}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="pt-5">
                    <button
                      type="button"
                      onClick={() => {
                        setSubmitError(null);
                        setSubmitSuccess(null);
                        setSelectedPlan(plan);
                      }}
                      className={`w-full py-2.5 px-3 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                        plan.highlight
                          ? 'bg-amber-500 hover:bg-amber-400 text-slate-950'
                          : 'bg-[#182238] hover:bg-[#22304D] text-slate-100 border border-white/[0.06]'
                      }`}
                    >
                      {isCurrentPlan
                        ? `Renew ${formatInr(plan.priceInr)}`
                        : `Choose ${formatInr(plan.priceInr)}`}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Accepted Payment Methods Summary */}
        <section
          aria-label="Accepted payment methods"
          className="pt-4 border-t border-white/[0.08] flex flex-wrap items-center justify-between gap-4 text-xs text-slate-400"
        >
          <div className="flex flex-wrap items-center gap-4">
            <span className="inline-flex items-center gap-1.5 text-slate-200 font-medium">
              <QrCode className="w-4 h-4 text-amber-400" aria-hidden="true" />
              <span>Instant UPI QR (GPay / PhonePe / Paytm)</span>
            </span>
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1.5 text-slate-200 font-medium">
              <Building2 className="w-4 h-4 text-amber-400" aria-hidden="true" />
              <span>Direct Bank Transfer (IMPS / NEFT)</span>
            </span>
          </div>
          <span className="text-xs text-slate-400">
            Support: <span className="text-slate-200 font-mono-tabular">{config.supportContact}</span>
          </span>
        </section>

        {/* User Payment Order History */}
        {user && (
          <section aria-label="My subscription orders" className="space-y-3 pt-4 border-t border-white/[0.08]">
            <h2 className="font-display text-base font-bold text-slate-100">
              Your Payment History
            </h2>

            {userOrders.length === 0 ? (
              <p className="text-xs text-slate-400">
                No subscription payments submitted yet. Select any plan above to upgrade after your{' '}
                {config.freeVideoLimit} free exports.
              </p>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-white/[0.08] bg-[#101624]">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-white/[0.08] text-slate-400">
                      <th className="py-3 px-4 font-semibold">Plan</th>
                      <th className="py-3 px-4 font-semibold text-right">Amount</th>
                      <th className="py-3 px-4 font-semibold">UTR / Reference</th>
                      <th className="py-3 px-4 font-semibold">Status</th>
                      <th className="py-3 px-4 font-semibold text-right">Date</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.06]">
                    {userOrders.map((ord) => (
                      <tr key={ord.id} className="hover:bg-white/[0.02]">
                        <td className="py-3 px-4 font-medium text-slate-100">{ord.planName}</td>
                        <td className="py-3 px-4 text-right font-mono-tabular text-slate-100">
                          {formatInr(ord.amountInr)}
                        </td>
                        <td className="py-3 px-4 font-mono-tabular text-slate-300">
                          {ord.utrReference}
                        </td>
                        <td className="py-3 px-4">
                          <span
                            className={`font-semibold ${
                              ord.status === 'approved'
                                ? 'text-emerald-400'
                                : ord.status === 'rejected'
                                  ? 'text-rose-400'
                                  : 'text-amber-400'
                            }`}
                          >
                            {ord.status === 'approved'
                              ? 'Approved & Active'
                              : ord.status === 'rejected'
                                ? `Rejected${ord.adminNote ? ` (${ord.adminNote})` : ''}`
                                : 'Pending Verification'}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right font-mono-tabular text-slate-400">
                          {new Date(ord.createdAtMs).toLocaleDateString()}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}
      </div>

      {/* Checkout & UTR Submission Dialog */}
      {selectedPlan && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="checkout-dialog-title"
          className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="w-full max-w-lg rounded-2xl bg-[#101624] border border-white/[0.12] shadow-2xl overflow-hidden">
            <div className="px-6 py-4 border-b border-white/[0.08] flex items-center justify-between">
              <div>
                <h2
                  id="checkout-dialog-title"
                  className="font-display text-base font-bold text-slate-50"
                >
                  Upgrade to {selectedPlan.name}
                </h2>
                <p className="text-xs text-amber-400 font-mono-tabular mt-0.5">
                  {formatInr(selectedPlan.priceInr)} ·{' '}
                  {selectedPlan.videoCredits === -1
                    ? 'Unlimited exports'
                    : `${selectedPlan.videoCredits} exports`}{' '}
                  · {selectedPlan.validityDays} days
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedPlan(null)}
                aria-label="Close checkout dialog"
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-[#161F33] cursor-pointer"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>

            <div className="p-6 space-y-5 max-h-[82vh] overflow-y-auto">
              {!user ? (
                <div className="space-y-4 text-center py-2">
                  <p className="text-xs text-slate-300 leading-relaxed">
                    Sign in with your Email, Phone Number (OTP), or Google account first so your
                    subscription and video credits stay synced to your profile.
                  </p>
                  <button
                    type="button"
                    onClick={openAuthModal}
                    className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-semibold transition-colors cursor-pointer"
                  >
                    <LogIn className="w-4 h-4" aria-hidden="true" />
                    <span>Sign In (Email / Phone / Google)</span>
                  </button>
                </div>
              ) : (
                <>
                  {/* Step 1: Pay Owner via Scannable UPI QR, Bank Account, or Payment Link */}
                  <div className="space-y-4">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-slate-100">
                        Step 1: Pay {formatInr(selectedPlan.priceInr)} to {config.merchantName}
                      </span>
                    </div>

                    {config.upiId && (
                      <div className="flex flex-col sm:flex-row items-center gap-4 pb-4 border-b border-white/[0.08]">
                        {upiDeepLink && (
                          <UpiQrCode
                            value={upiDeepLink}
                            size={128}
                            label={`Scan to pay ${formatInr(selectedPlan.priceInr)}`}
                          />
                        )}
                        <div className="flex-1 w-full space-y-2.5">
                          <div>
                            <div className="text-[11px] font-medium text-slate-400 mb-1">
                              UPI ID (GPay / PhonePe / Paytm)
                            </div>
                            <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-[#090D16] border border-white/[0.1]">
                              <span className="text-xs font-mono-tabular text-slate-100 truncate">
                                {config.upiId}
                              </span>
                              <button
                                type="button"
                                onClick={() => void handleCopyText('upi', config.upiId)}
                                className="inline-flex items-center gap-1 text-xs font-semibold text-amber-400 hover:text-amber-300 shrink-0 cursor-pointer"
                              >
                                <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>{copiedKey === 'upi' ? 'Copied' : 'Copy'}</span>
                              </button>
                            </div>
                          </div>

                          {upiDeepLink && (
                            <a
                              href={upiDeepLink}
                              className="w-full inline-flex items-center justify-center gap-2 py-2 px-3 rounded-lg bg-[#161F33] hover:bg-[#1D2942] border border-white/[0.08] text-xs font-semibold text-slate-100 transition-colors"
                            >
                              <ExternalLink className="w-3.5 h-3.5 text-amber-400" aria-hidden="true" />
                              <span>Pay {formatInr(selectedPlan.priceInr)} in UPI App</span>
                            </a>
                          )}
                        </div>
                      </div>
                    )}

                    {hasBankAccount && (
                      <div className="space-y-2 pb-4 border-b border-white/[0.08]">
                        <div className="text-[11px] font-medium text-slate-400">
                          Direct Bank Account (IMPS / NEFT)
                        </div>
                        <div className="space-y-2 text-xs">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-slate-400">Account Holder</span>
                            <span className="font-semibold text-slate-100 text-right">
                              {config.bankAccountHolder}
                            </span>
                          </div>
                          {config.bankName && (
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-slate-400">Bank Name</span>
                              <span className="text-slate-200 text-right">{config.bankName}</span>
                            </div>
                          )}
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-slate-400">Account No.</span>
                            <div className="inline-flex items-center gap-2">
                              <span className="font-mono-tabular text-slate-100">
                                {config.bankAccountNumber}
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  void handleCopyText('bankAcc', config.bankAccountNumber)
                                }
                                className="text-[11px] font-semibold text-amber-400 hover:text-amber-300 cursor-pointer"
                              >
                                {copiedKey === 'bankAcc' ? 'Copied' : 'Copy'}
                              </button>
                            </div>
                          </div>
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-slate-400">IFSC Code</span>
                            <div className="inline-flex items-center gap-2">
                              <span className="font-mono-tabular text-slate-100">
                                {config.bankIfscCode}
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  void handleCopyText('bankIfsc', config.bankIfscCode)
                                }
                                className="text-[11px] font-semibold text-amber-400 hover:text-amber-300 cursor-pointer"
                              >
                                {copiedKey === 'bankIfsc' ? 'Copied' : 'Copy'}
                              </button>
                            </div>
                          </div>
                        </div>
                      </div>
                    )}

                    {!payoutReady && (
                      <div className="p-3.5 rounded-lg bg-[#090D16] border border-white/[0.08] space-y-2">
                        <p className="text-xs text-slate-300 leading-relaxed">
                          Receiving UPI or Bank account details have not been added yet by the app
                          owner. Contact{' '}
                          <span className="text-slate-100 font-mono-tabular">{config.supportContact}</span>{' '}
                          or ask the owner to add their account in Owner Payout Setup.
                        </p>
                      </div>
                    )}

                    {safePaymentLink && (
                      <a
                        href={safePaymentLink}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg bg-[#161F33] hover:bg-[#1D2942] border border-white/[0.08] text-xs font-semibold text-slate-100 transition-colors"
                      >
                        <ExternalLink className="w-3.5 h-3.5 text-amber-400" aria-hidden="true" />
                        <span>Open Online Payment Checkout</span>
                      </a>
                    )}
                  </div>

                  {/* Step 2: Submit UTR / Transaction ID */}
                  <form onSubmit={handleSubmitOrder} className="space-y-4 pt-3 border-t border-white/[0.08]">
                    <div>
                      <label
                        htmlFor="checkout-method"
                        className="block text-xs font-medium text-slate-300 mb-1"
                      >
                        Payment Method Used
                      </label>
                      <select
                        id="checkout-method"
                        value={paymentMethod}
                        onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                        className="w-full px-3 py-2 rounded-lg bg-[#090D16] border border-white/[0.1] text-xs text-slate-100"
                      >
                        <option value="upi">UPI (PhonePe / GPay / Paytm / BHIM)</option>
                        <option value="bank_transfer">Bank Transfer (IMPS / NEFT)</option>
                        <option value="payment_link">Online Payment Link</option>
                      </select>
                    </div>

                    <div>
                      <label
                        htmlFor="checkout-utr-input"
                        className="block text-xs font-medium text-slate-300 mb-1"
                      >
                        Step 2: Enter UTR / Transaction Reference ID
                      </label>
                      <input
                        id="checkout-utr-input"
                        type="text"
                        required
                        minLength={4}
                        maxLength={64}
                        value={utrInput}
                        onChange={(e) => {
                          setUtrInput(e.target.value);
                          if (submitError) setSubmitError(null);
                        }}
                        placeholder="e.g. 423512345678"
                        className="w-full px-3 py-2 rounded-lg bg-[#090D16] border border-white/[0.1] text-xs font-mono-tabular text-slate-100 focus:outline-none focus:border-amber-500"
                      />
                    </div>

                    {submitError && (
                      <p role="alert" className="text-xs font-medium text-rose-400">
                        {submitError}
                      </p>
                    )}

                    <div className="flex items-center justify-end gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => setSelectedPlan(null)}
                        className="px-4 py-2 rounded-lg text-xs font-semibold text-slate-300 hover:bg-[#161F33] cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={submitting}
                        className="px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-slate-950 text-xs font-semibold transition-colors cursor-pointer"
                      >
                        {submitting ? 'Submitting...' : 'Submit Payment Proof'}
                      </button>
                    </div>
                  </form>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
