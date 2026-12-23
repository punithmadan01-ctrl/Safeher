import { AlertCircle, CheckCircle2, Eye, EyeOff } from 'lucide-react';
import React, { useState } from 'react';
import { PublicLayout } from '../components/PublicLayout.tsx';
import { useAuth } from '../context/AuthContext.tsx';
import { apiFetch } from '../lib/api.ts';
import { useNavigate } from '../lib/router.ts';
import type { SafeUser, UserPrivacySetting, UserProfile } from '../types.ts';

export function LoginPage({ adminOnly = false }: { adminOnly?: boolean }) {
  const nav = useNavigate();
  const { setSession } = useAuth();
  const [email, setEmail] = useState(adminOnly ? 'admin@safeher.local' : '');
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [remember, setRemember] = useState(true);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const data = await apiFetch<{
        token: string;
        user: SafeUser;
        profile: UserProfile | null;
        privacy: UserPrivacySetting | null;
      }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password, roleHint: adminOnly ? 'admin' : undefined }),
      });
      setSession(data);
      if (data.user.role === 'admin') {
        nav('/admin');
      } else {
        nav('/app');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <PublicLayout>
      <section className="max-w-md mx-auto px-6 py-16">
        <div className="bg-white border border-[#E5E2F0] rounded-2xl p-8">
          <p className="text-xs font-semibold text-[#6C3CE9] mb-2">
            {adminOnly ? 'Administrator Access' : 'SafeHer Account'}
          </p>
          <h1 className="text-2xl font-bold tracking-tight text-[#17152B]">
            {adminOnly ? 'Admin Login' : 'Sign in to SafeHer'}
          </h1>
          <p className="mt-1.5 text-sm text-[#645E80]">
            {adminOnly
              ? 'Permission-protected operations and safety moderation portal.'
              : 'Access your SOS dashboard, trusted contacts, and journey monitor.'}
          </p>

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            {error && (
              <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700 flex items-start gap-2">
                <AlertCircle size={15} className="shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            <label className="block text-sm">
              <span className="font-medium text-[#17152B]">Email Address</span>
              <input
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="mt-1.5 w-full rounded-lg border border-[#D8D3E8] px-3.5 py-2.5 text-sm focus:border-[#6C3CE9] focus:outline-none"
              />
            </label>

            <label className="block text-sm">
              <span className="font-medium text-[#17152B]">Password</span>
              <div className="relative mt-1.5">
                <input
                  type={showPw ? 'text' : 'password'}
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full rounded-lg border border-[#D8D3E8] px-3.5 py-2.5 pr-10 text-sm focus:border-[#6C3CE9] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPw((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[#645E80] hover:text-[#17152B] cursor-pointer"
                  aria-label={showPw ? 'Hide password' : 'Show password'}
                >
                  {showPw ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </label>

            <div className="flex items-center justify-between text-xs pt-1">
              <label className="inline-flex items-center gap-2 text-[#4A4665] cursor-pointer">
                <input
                  type="checkbox"
                  checked={remember}
                  onChange={(e) => setRemember(e.target.checked)}
                  className="rounded border-[#D8D3E8] accent-[#6C3CE9]"
                />
                Remember me
              </label>
              <button
                type="button"
                onClick={() => nav('/forgot-password')}
                className="text-[#6C3CE9] font-medium hover:underline cursor-pointer"
              >
                Forgot password?
              </button>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2.5 px-4 rounded-lg bg-[#6C3CE9] hover:bg-[#5828D1] disabled:opacity-60 text-white text-sm font-semibold transition-colors cursor-pointer"
            >
              {submitting ? 'Signing in...' : adminOnly ? 'Sign In as Admin' : 'Sign In'}
            </button>
          </form>

          {/* Demo credentials clearly disclosed for academic demonstration */}
          <div className="mt-6 pt-5 border-t border-[#E5E2F0] text-xs text-[#645E80] space-y-1.5">
            <p className="font-semibold text-[#17152B]">Demo Credentials (for testing)</p>
            {adminOnly ? (
              <p className="font-mono">admin@safeher.local / SafeHerAdmin#2026</p>
            ) : (
              <>
                <p className="font-mono">User: ananya@safeher.local / SafeHerUser#2026</p>
                <p className="font-mono">Admin: admin@safeher.local / SafeHerAdmin#2026</p>
              </>
            )}
          </div>

          {!adminOnly && (
            <p className="mt-5 text-center text-xs text-[#645E80]">
              New to SafeHer?{' '}
              <button
                type="button"
                onClick={() => nav('/register')}
                className="text-[#6C3CE9] font-semibold hover:underline cursor-pointer"
              >
                Create an account
              </button>
            </p>
          )}
        </div>
      </section>
    </PublicLayout>
  );
}

export function RegisterPage() {
  const nav = useNavigate();
  const { setSession } = useAuth();
  const [form, setForm] = useState({
    fullName: '',
    email: '',
    phone: '',
    dateOfBirth: '',
    password: '',
    confirmPassword: '',
    city: '',
    state: '',
    emergencyContactConsent: false,
    termsAccepted: false,
  });
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    if (form.password !== form.confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    setSubmitting(true);
    try {
      const data = await apiFetch<{
        token: string;
        user: SafeUser;
        profile: UserProfile | null;
        privacy: UserPrivacySetting | null;
      }>('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify(form),
      });
      setSession(data);
      nav('/app');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to register.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <PublicLayout>
      <section className="max-w-xl mx-auto px-6 py-14">
        <div className="bg-white border border-[#E5E2F0] rounded-2xl p-8">
          <p className="text-xs font-semibold text-[#6C3CE9] mb-2">Create Account</p>
          <h1 className="text-2xl font-bold tracking-tight text-[#17152B]">Register for SafeHer</h1>
          <p className="mt-1.5 text-sm text-[#645E80]">
            Set up your personal safety profile to manage contacts, SOS alerts, and journeys.
          </p>

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            {error && (
              <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700 flex items-start gap-2">
                <AlertCircle size={15} className="shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="block text-sm">
                <span className="font-medium text-[#17152B]">Full Name *</span>
                <input
                  type="text"
                  required
                  value={form.fullName}
                  onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                  className="mt-1.5 w-full rounded-lg border border-[#D8D3E8] px-3.5 py-2 text-sm focus:border-[#6C3CE9] focus:outline-none"
                />
              </label>
              <label className="block text-sm">
                <span className="font-medium text-[#17152B]">Email Address *</span>
                <input
                  type="email"
                  required
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  className="mt-1.5 w-full rounded-lg border border-[#D8D3E8] px-3.5 py-2 text-sm focus:border-[#6C3CE9] focus:outline-none"
                />
              </label>
              <label className="block text-sm">
                <span className="font-medium text-[#17152B]">Mobile Number *</span>
                <input
                  type="tel"
                  required
                  placeholder="+91 9845012345"
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  className="mt-1.5 w-full rounded-lg border border-[#D8D3E8] px-3.5 py-2 text-sm focus:border-[#6C3CE9] focus:outline-none"
                />
              </label>
              <label className="block text-sm">
                <span className="font-medium text-[#17152B]">Date of Birth</span>
                <input
                  type="date"
                  value={form.dateOfBirth}
                  onChange={(e) => setForm({ ...form, dateOfBirth: e.target.value })}
                  className="mt-1.5 w-full rounded-lg border border-[#D8D3E8] px-3.5 py-2 text-sm focus:border-[#6C3CE9] focus:outline-none"
                />
              </label>
              <label className="block text-sm">
                <span className="font-medium text-[#17152B]">City *</span>
                <input
                  type="text"
                  required
                  value={form.city}
                  onChange={(e) => setForm({ ...form, city: e.target.value })}
                  className="mt-1.5 w-full rounded-lg border border-[#D8D3E8] px-3.5 py-2 text-sm focus:border-[#6C3CE9] focus:outline-none"
                />
              </label>
              <label className="block text-sm">
                <span className="font-medium text-[#17152B]">State *</span>
                <input
                  type="text"
                  required
                  value={form.state}
                  onChange={(e) => setForm({ ...form, state: e.target.value })}
                  className="mt-1.5 w-full rounded-lg border border-[#D8D3E8] px-3.5 py-2 text-sm focus:border-[#6C3CE9] focus:outline-none"
                />
              </label>
              <label className="block text-sm">
                <span className="font-medium text-[#17152B]">Password *</span>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={form.password}
                  onChange={(e) => setForm({ ...form, password: e.target.value })}
                  className="mt-1.5 w-full rounded-lg border border-[#D8D3E8] px-3.5 py-2 text-sm focus:border-[#6C3CE9] focus:outline-none"
                />
              </label>
              <label className="block text-sm">
                <span className="font-medium text-[#17152B]">Confirm Password *</span>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={form.confirmPassword}
                  onChange={(e) => setForm({ ...form, confirmPassword: e.target.value })}
                  className="mt-1.5 w-full rounded-lg border border-[#D8D3E8] px-3.5 py-2 text-sm focus:border-[#6C3CE9] focus:outline-none"
                />
              </label>
            </div>

            <div className="space-y-2.5 pt-2 text-xs text-[#4A4665]">
              <label className="flex items-start gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  required
                  checked={form.emergencyContactConsent}
                  onChange={(e) => setForm({ ...form, emergencyContactConsent: e.target.checked })}
                  className="mt-0.5 accent-[#6C3CE9]"
                />
                <span>
                  I consent to SafeHer generating emergency notification logs and share links for the emergency contacts I add.
                </span>
              </label>
              <label className="flex items-start gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  required
                  checked={form.termsAccepted}
                  onChange={(e) => setForm({ ...form, termsAccepted: e.target.checked })}
                  className="mt-0.5 accent-[#6C3CE9]"
                />
                <span>
                  I agree to the{' '}
                  <button type="button" onClick={() => nav('/terms')} className="text-[#6C3CE9] underline">
                    Terms &amp; Conditions
                  </button>{' '}
                  and{' '}
                  <button type="button" onClick={() => nav('/privacy')} className="text-[#6C3CE9] underline">
                    Privacy Policy
                  </button>
                  .
                </span>
              </label>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2.5 px-4 rounded-lg bg-[#6C3CE9] hover:bg-[#5828D1] disabled:opacity-60 text-white text-sm font-semibold cursor-pointer"
            >
              {submitting ? 'Creating Account...' : 'Create Account'}
            </button>
          </form>

          <p className="mt-5 text-center text-xs text-[#645E80]">
            Already registered?{' '}
            <button
              type="button"
              onClick={() => nav('/login')}
              className="text-[#6C3CE9] font-semibold hover:underline cursor-pointer"
            >
              Sign in
            </button>
          </p>
        </div>
      </section>
    </PublicLayout>
  );
}

export function ForgotPasswordPage() {
  const nav = useNavigate();
  const [email, setEmail] = useState('');
  const [demoToken, setDemoToken] = useState('');
  const [tokenInput, setTokenInput] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [step, setStep] = useState<'request' | 'reset' | 'done'>('request');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  async function requestReset(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setMessage('');
    try {
      const res = await apiFetch<{ message: string; demoResetToken: string | null }>(
        '/api/auth/forgot-password',
        { method: 'POST', body: JSON.stringify({ email }) },
      );
      setMessage(res.message);
      if (res.demoResetToken) {
        setDemoToken(res.demoResetToken);
        setTokenInput(res.demoResetToken);
      }
      setStep('reset');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Request failed.');
    }
  }

  async function submitReset(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    try {
      const res = await apiFetch<{ message: string }>('/api/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({ token: tokenInput, newPassword }),
      });
      setMessage(res.message);
      setStep('done');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reset password.');
    }
  }

  return (
    <PublicLayout>
      <section className="max-w-md mx-auto px-6 py-16">
        <div className="bg-white border border-[#E5E2F0] rounded-2xl p-8">
          <h1 className="text-2xl font-bold text-[#17152B]">Reset Password</h1>
          <p className="mt-1.5 text-sm text-[#645E80]">
            Recover access to your SafeHer account securely.
          </p>

          {error && (
            <div className="mt-4 p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">{error}</div>
          )}
          {message && (
            <div className="mt-4 p-3 rounded-lg bg-[#F1EEF9] border border-[#D8D3E8] text-xs text-[#17152B]">
              {message}
              {demoToken && <div className="mt-1.5 font-mono font-semibold break-all">Token: {demoToken}</div>}
            </div>
          )}

          {step === 'request' && (
            <form onSubmit={requestReset} className="mt-6 space-y-4">
              <label className="block text-sm">
                <span className="font-medium text-[#17152B]">Registered Email</span>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-[#D8D3E8] px-3.5 py-2.5 text-sm focus:border-[#6C3CE9] focus:outline-none"
                />
              </label>
              <button
                type="submit"
                className="w-full py-2.5 rounded-lg bg-[#6C3CE9] hover:bg-[#5828D1] text-white text-sm font-semibold cursor-pointer"
              >
                Request Reset Token
              </button>
            </form>
          )}

          {step === 'reset' && (
            <form onSubmit={submitReset} className="mt-6 space-y-4">
              <label className="block text-sm">
                <span className="font-medium text-[#17152B]">Reset Token</span>
                <input
                  type="text"
                  required
                  value={tokenInput}
                  onChange={(e) => setTokenInput(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-[#D8D3E8] px-3.5 py-2.5 text-sm font-mono focus:border-[#6C3CE9] focus:outline-none"
                />
              </label>
              <label className="block text-sm">
                <span className="font-medium text-[#17152B]">New Password (min 8 chars)</span>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-[#D8D3E8] px-3.5 py-2.5 text-sm focus:border-[#6C3CE9] focus:outline-none"
                />
              </label>
              <button
                type="submit"
                className="w-full py-2.5 rounded-lg bg-[#6C3CE9] hover:bg-[#5828D1] text-white text-sm font-semibold cursor-pointer"
              >
                Update Password
              </button>
            </form>
          )}

          {step === 'done' && (
            <div className="mt-6 flex flex-col gap-3">
              <div className="flex items-center gap-2 text-sm text-[#16A34A] font-medium">
                <CheckCircle2 size={16} />
                Password updated.
              </div>
              <button
                type="button"
                onClick={() => nav('/login')}
                className="w-full py-2.5 rounded-lg bg-[#6C3CE9] text-white text-sm font-semibold cursor-pointer"
              >
                Return to Login
              </button>
            </div>
          )}
        </div>
      </section>
    </PublicLayout>
  );
}
