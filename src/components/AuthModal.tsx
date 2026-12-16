import { useState } from 'react';
import { KeyRound, LogIn, Mail, Phone, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

type AuthTab = 'email' | 'phone';
type EmailMode = 'signin' | 'signup';

const RECAPTCHA_CONTAINER_ID = 'tooncraft-phone-recaptcha';

export function AuthModal() {
  const {
    authModalOpen,
    closeAuthModal,
    authError,
    authNotice,
    authBusy,
    phoneOtpSentTo,
    clearAuthMessages,
    signInWithGoogle,
    signInWithEmail,
    signUpWithEmail,
    resetEmailPassword,
    sendPhoneOtp,
    verifyPhoneOtp,
    resetPhoneOtpFlow,
    config,
  } = useAuth();

  const [tab, setTab] = useState<AuthTab>('email');
  const [emailMode, setEmailMode] = useState<EmailMode>('signin');
  const [nameInput, setNameInput] = useState('');
  const [emailInput, setEmailInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [phoneInput, setPhoneInput] = useState('');
  const [otpInput, setOtpInput] = useState('');

  if (!authModalOpen) return null;

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (emailMode === 'signin') {
      await signInWithEmail(emailInput, passwordInput);
    } else {
      await signUpWithEmail(emailInput, passwordInput, nameInput);
    }
  };

  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    await sendPhoneOtp(phoneInput, RECAPTCHA_CONTAINER_ID);
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    await verifyPhoneOtp(otpInput);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
      className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-4"
    >
      <div className="w-full max-w-md rounded-2xl bg-[#101624] border border-white/[0.12] shadow-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-white/[0.08] flex items-center justify-between">
          <div>
            <h2
              id="auth-modal-title"
              className="font-display text-base font-bold text-slate-50"
            >
              Sign In to ToonCraft Studio
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Includes{' '}
              <span className="text-amber-400 font-semibold font-mono-tabular">
                {config.freeVideoLimit} free video exports
              </span>{' '}
              · Unlimited duration
            </p>
          </div>
          <button
            type="button"
            onClick={closeAuthModal}
            aria-label="Close sign-in modal"
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-[#161F33] transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          {/* Email / Phone Method Switcher */}
          <div
            role="tablist"
            aria-label="Sign-in method"
            className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[#090D16] border border-white/[0.06]"
          >
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'email'}
              onClick={() => {
                setTab('email');
                clearAuthMessages();
              }}
              className={`inline-flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                tab === 'email'
                  ? 'bg-[#1A243A] text-amber-400'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Mail className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Email</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'phone'}
              onClick={() => {
                setTab('phone');
                clearAuthMessages();
              }}
              className={`inline-flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                tab === 'phone'
                  ? 'bg-[#1A243A] text-amber-400'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Phone className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Phone OTP</span>
            </button>
          </div>

          {/* EMAIL SIGN-IN / SIGN-UP TAB */}
          {tab === 'email' && (
            <form onSubmit={handleEmailSubmit} className="space-y-3.5">
              {emailMode === 'signup' && (
                <div>
                  <label
                    htmlFor="auth-display-name"
                    className="block text-xs font-medium text-slate-300 mb-1"
                  >
                    Your Name
                  </label>
                  <input
                    id="auth-display-name"
                    type="text"
                    maxLength={80}
                    value={nameInput}
                    onChange={(e) => setNameInput(e.target.value)}
                    placeholder="e.g. Rahul Studio"
                    className="w-full px-3 py-2 rounded-lg bg-[#090D16] border border-white/[0.1] text-xs text-slate-100 focus:outline-none focus:border-amber-500"
                  />
                </div>
              )}

              <div>
                <label
                  htmlFor="auth-email"
                  className="block text-xs font-medium text-slate-300 mb-1"
                >
                  Email Address
                </label>
                <input
                  id="auth-email"
                  type="email"
                  required
                  autoComplete="email"
                  value={emailInput}
                  onChange={(e) => {
                    setEmailInput(e.target.value);
                    if (authError) clearAuthMessages();
                  }}
                  placeholder="you@example.com"
                  className="w-full px-3 py-2 rounded-lg bg-[#090D16] border border-white/[0.1] text-xs text-slate-100 focus:outline-none focus:border-amber-500"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label
                    htmlFor="auth-password"
                    className="block text-xs font-medium text-slate-300"
                  >
                    Password
                  </label>
                  {emailMode === 'signin' && (
                    <button
                      type="button"
                      disabled={authBusy}
                      onClick={() => void resetEmailPassword(emailInput)}
                      className="text-[11px] font-medium text-amber-400 hover:text-amber-300 cursor-pointer"
                    >
                      Forgot password?
                    </button>
                  )}
                </div>
                <input
                  id="auth-password"
                  type="password"
                  required
                  minLength={6}
                  autoComplete={emailMode === 'signin' ? 'current-password' : 'new-password'}
                  value={passwordInput}
                  onChange={(e) => {
                    setPasswordInput(e.target.value);
                    if (authError) clearAuthMessages();
                  }}
                  placeholder="Minimum 6 characters"
                  className="w-full px-3 py-2 rounded-lg bg-[#090D16] border border-white/[0.1] text-xs text-slate-100 focus:outline-none focus:border-amber-500"
                />
              </div>

              <button
                type="submit"
                disabled={authBusy}
                className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-slate-950 text-xs font-semibold transition-colors cursor-pointer"
              >
                <LogIn className="w-4 h-4" aria-hidden="true" />
                <span>
                  {authBusy
                    ? 'Please wait...'
                    : emailMode === 'signin'
                      ? 'Sign In with Email'
                      : 'Create Account with Email'}
                </span>
              </button>

              <p className="text-center text-xs text-slate-400">
                {emailMode === 'signin' ? "Don't have an account? " : 'Already have an account? '}
                <button
                  type="button"
                  onClick={() => {
                    setEmailMode((m) => (m === 'signin' ? 'signup' : 'signin'));
                    clearAuthMessages();
                  }}
                  className="text-amber-400 hover:text-amber-300 font-semibold cursor-pointer"
                >
                  {emailMode === 'signin' ? 'Create Account' : 'Sign In'}
                </button>
              </p>
            </form>
          )}

          {/* PHONE OTP TAB */}
          {tab === 'phone' && (
            <div className="space-y-3.5">
              {!phoneOtpSentTo ? (
                <form onSubmit={handleSendOtp} className="space-y-3.5">
                  <div>
                    <label
                      htmlFor="auth-phone"
                      className="block text-xs font-medium text-slate-300 mb-1"
                    >
                      Mobile Number (India +91 or Country Code)
                    </label>
                    <input
                      id="auth-phone"
                      type="tel"
                      required
                      autoComplete="tel"
                      value={phoneInput}
                      onChange={(e) => {
                        setPhoneInput(e.target.value);
                        if (authError) clearAuthMessages();
                      }}
                      placeholder="e.g. 9876543210 or +919876543210"
                      className="w-full px-3 py-2 rounded-lg bg-[#090D16] border border-white/[0.1] text-xs font-mono-tabular text-slate-100 focus:outline-none focus:border-amber-500"
                    />
                    <p className="text-[11px] text-slate-500 mt-1">
                      10-digit Indian numbers automatically use +91.
                    </p>
                  </div>

                  <button
                    type="submit"
                    disabled={authBusy}
                    className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-slate-950 text-xs font-semibold transition-colors cursor-pointer"
                  >
                    <Phone className="w-4 h-4" aria-hidden="true" />
                    <span>{authBusy ? 'Sending OTP...' : 'Send 6-Digit SMS OTP'}</span>
                  </button>
                </form>
              ) : (
                <form onSubmit={handleVerifyOtp} className="space-y-3.5">
                  <div className="flex items-center justify-between text-xs text-slate-300">
                    <span>
                      OTP sent to{' '}
                      <span className="font-mono-tabular text-amber-400">{phoneOtpSentTo}</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setOtpInput('');
                        resetPhoneOtpFlow();
                      }}
                      className="text-slate-400 hover:text-slate-200 underline cursor-pointer"
                    >
                      Change
                    </button>
                  </div>

                  <div>
                    <label
                      htmlFor="auth-otp"
                      className="block text-xs font-medium text-slate-300 mb-1"
                    >
                      Enter 6-Digit OTP
                    </label>
                    <input
                      id="auth-otp"
                      type="text"
                      inputMode="numeric"
                      required
                      maxLength={6}
                      value={otpInput}
                      onChange={(e) => {
                        setOtpInput(e.target.value.replace(/[^0-9]/g, ''));
                        if (authError) clearAuthMessages();
                      }}
                      placeholder="123456"
                      className="w-full px-3 py-2.5 rounded-lg bg-[#090D16] border border-white/[0.1] text-sm tracking-widest font-mono-tabular text-slate-100 text-center focus:outline-none focus:border-amber-500"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={authBusy}
                    className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-slate-950 text-xs font-semibold transition-colors cursor-pointer"
                  >
                    <KeyRound className="w-4 h-4" aria-hidden="true" />
                    <span>{authBusy ? 'Verifying...' : 'Verify OTP & Sign In'}</span>
                  </button>
                </form>
              )}

              {/* Invisible reCAPTCHA mount target for Firebase Phone Auth */}
              <div id={RECAPTCHA_CONTAINER_ID} />
            </div>
          )}

          {authNotice && (
            <p role="status" className="text-xs font-medium text-emerald-400 leading-relaxed">
              {authNotice}
            </p>
          )}

          {authError && (
            <p role="alert" className="text-xs font-medium text-rose-400 leading-relaxed">
              {authError}
            </p>
          )}

          {/* Divider + Google Sign-In */}
          <div className="relative flex items-center py-0.5">
            <div className="flex-1 border-t border-white/[0.08]" />
            <span className="px-3 text-[11px] text-slate-500 uppercase tracking-wider">or</span>
            <div className="flex-1 border-t border-white/[0.08]" />
          </div>

          <button
            type="button"
            disabled={authBusy}
            onClick={() => void signInWithGoogle()}
            className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-[#161F33] hover:bg-[#1D2942] border border-white/[0.08] disabled:opacity-50 text-slate-100 text-xs font-semibold transition-colors cursor-pointer"
          >
            <LogIn className="w-4 h-4 text-amber-400" aria-hidden="true" />
            <span>Continue with Google</span>
          </button>
        </div>
      </div>
    </div>
  );
}
