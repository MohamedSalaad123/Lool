import React, { useEffect, useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { AlertTriangle, Eye, EyeOff, KeyRound, Shield } from 'lucide-react';
import { BrandLogo } from '../../components/BrandLogo';
import { useAuth } from '../../contexts/AuthContext';
import { useLanguage } from '../../contexts/LanguageContext';
import { useToast } from '../../contexts/ToastContext';
import { api } from '../../services/api';

export function LoginPage() {
  const { user, loading, needsSetup, isPersistent, login, verify2FA, setupOwner } = useAuth();
  const { t } = useLanguage();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [authMode, setAuthMode] = useState<'login' | 'setup'>('login');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [challengeToken, setChallengeToken] = useState<string | null>(null);
  const [totpCode, setTotpCode] = useState('');
  const [forgotMode, setForgotMode] = useState(false);

  useEffect(() => {
    if (!loading) {
      setAuthMode(needsSetup ? 'setup' : 'login');
    }
  }, [loading, needsSetup]);

  if (!loading && user) {
    return <Navigate to="/admin" replace />;
  }

  const handleSetup = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await setupOwner(fullName, email, password);
      showToast('Super Admin workspace initialized.', 'success');
      navigate('/admin');
    } catch (err: any) {
      showToast(err.response?.data?.error || 'Setup failed.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const result = await login(email, password, rememberMe);
      if (result.requires2FA && result.challengeToken) {
        setChallengeToken(result.challengeToken);
      } else {
        navigate('/admin');
      }
    } catch (err: any) {
      showToast(err.response?.data?.error || 'Invalid credentials.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handle2FA = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!challengeToken) return;
    setSubmitting(true);
    try {
      await verify2FA(challengeToken, totpCode);
      navigate('/admin');
    } catch (err: any) {
      showToast(err.response?.data?.error || 'Invalid 2FA code.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleForgot = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await api.post('/auth/forgot-password', { email });
      showToast(res.data?.message || 'Reset request logged.', 'info');
      setForgotMode(false);
    } catch {
      showToast('Unable to process request.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-[82vh] flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-[#1B3A6B] bg-white dark:bg-[#0B2247] p-8 shadow-sm">
        <div className="mb-6 flex justify-center">
          <BrandLogo variant="main" size="md" />
        </div>

        {!loading && !isPersistent && (
          <div className="mb-5 p-3.5 rounded-xl border border-amber-300/80 dark:border-amber-500/40 bg-amber-50 dark:bg-amber-500/10 text-amber-900 dark:text-amber-200 text-xs leading-relaxed flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
            <span>{t.auth.ephemeralWarning}</span>
          </div>
        )}

        {!loading && needsSetup && !challengeToken && !forgotMode && (
          <div className="mb-5 grid grid-cols-2 gap-1 p-1 rounded-xl border border-slate-200 dark:border-[#1B3A6B] bg-[#F3F6FA] dark:bg-[#071B3A]">
            <button
              type="button"
              onClick={() => setAuthMode('login')}
              className={`py-2 px-3 rounded-lg text-xs font-semibold transition-colors ${
                authMode === 'login'
                  ? 'bg-[#1264D8] text-white'
                  : 'text-slate-600 dark:text-slate-300 hover:text-[#071B3A] dark:hover:text-white'
              }`}
            >
              {t.auth.signIn}
            </button>
            <button
              type="button"
              onClick={() => setAuthMode('setup')}
              className={`py-2 px-3 rounded-lg text-xs font-semibold transition-colors ${
                authMode === 'setup'
                  ? 'bg-[#1264D8] text-white'
                  : 'text-slate-600 dark:text-slate-300 hover:text-[#071B3A] dark:hover:text-white'
              }`}
            >
              {t.auth.createOwner}
            </button>
          </div>
        )}

        {loading ? (
          <p className="text-sm text-slate-500">{t.common.loading}</p>
        ) : needsSetup && authMode === 'setup' ? (
          <form onSubmit={handleSetup} className="space-y-4">
            <div className="p-3.5 rounded-xl bg-[#F3F6FA] dark:bg-[#071B3A] border border-slate-200 dark:border-[#1B3A6B]">
              <div className="flex items-center gap-2 text-xs font-bold text-[#1264D8] dark:text-[#16B8E8] mb-1">
                <Shield className="w-4 h-4" />
                <span>{t.auth.setupTitle}</span>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                {t.auth.noAccountNotice}
              </p>
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1.5">{t.auth.fullName}</label>
              <input
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Mohamed Abdi"
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-[#1B3A6B] bg-white dark:bg-[#071B3A] text-sm focus:outline-none focus:border-[#1264D8]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1.5">{t.auth.email}</label>
              <input
                required
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="owner@looltech.so"
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-[#1B3A6B] bg-white dark:bg-[#071B3A] text-sm focus:outline-none focus:border-[#1264D8]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1.5">{t.auth.password}</label>
              <div className="relative">
                <input
                  required
                  minLength={8}
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full px-3.5 py-2.5 pr-10 rounded-lg border border-slate-300 dark:border-[#1B3A6B] bg-white dark:bg-[#071B3A] text-sm focus:outline-none focus:border-[#1264D8]"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2.5 rounded-lg bg-[#1264D8] hover:bg-[#0F53B6] text-white text-sm font-semibold transition-colors"
            >
              {submitting ? t.common.loading : t.auth.createOwner}
            </button>
          </form>
        ) : challengeToken ? (
          <form onSubmit={handle2FA} className="space-y-4">
            <div className="flex items-center gap-2 text-base font-bold text-[#071B3A] dark:text-white">
              <KeyRound className="w-5 h-5 text-[#1264D8] dark:text-[#16B8E8]" />
              <span>{t.auth.twoFactorTitle}</span>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300">{t.auth.twoFactorPrompt}</p>
            <input
              required
              maxLength={6}
              value={totpCode}
              onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, ''))}
              placeholder="000000"
              className="w-full px-4 py-3 text-center font-mono text-xl tracking-[0.35em] rounded-lg border border-slate-300 dark:border-[#1B3A6B] bg-white dark:bg-[#071B3A] focus:outline-none focus:border-[#1264D8]"
            />
            <button
              type="submit"
              disabled={submitting || totpCode.length !== 6}
              className="w-full py-2.5 rounded-lg bg-[#1264D8] hover:bg-[#0F53B6] disabled:opacity-60 text-white text-sm font-semibold"
            >
              {t.auth.verifyCode}
            </button>
            <button
              type="button"
              onClick={() => setChallengeToken(null)}
              className="w-full text-xs text-slate-500 hover:underline"
            >
              {t.auth.backToLogin}
            </button>
          </form>
        ) : forgotMode ? (
          <form onSubmit={handleForgot} className="space-y-4">
            <h1 className="font-display text-xl font-bold">{t.auth.forgotPassword}</h1>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              Enter your registered staff email to log a password reset request for your Super Admin.
            </p>
            <input
              required
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@looltech.so"
              className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-[#1B3A6B] bg-white dark:bg-[#071B3A] text-sm"
            />
            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2.5 rounded-lg bg-[#1264D8] text-white text-sm font-semibold"
            >
              Submit Request
            </button>
            <button
              type="button"
              onClick={() => setForgotMode(false)}
              className="w-full text-xs text-slate-500 hover:underline"
            >
              {t.auth.backToLogin}
            </button>
          </form>
        ) : (
          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <h1 className="font-display text-xl font-bold text-[#071B3A] dark:text-white">
                {t.auth.loginTitle}
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                {t.auth.loginSubtitle}
              </p>
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1.5">{t.auth.email}</label>
              <input
                required
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-[#1B3A6B] bg-white dark:bg-[#071B3A] text-sm focus:outline-none focus:border-[#1264D8]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1.5">{t.auth.password}</label>
              <div className="relative">
                <input
                  required
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full px-3.5 py-2.5 pr-10 rounded-lg border border-slate-300 dark:border-[#1B3A6B] bg-white dark:bg-[#071B3A] text-sm focus:outline-none focus:border-[#1264D8]"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  aria-label="Toggle password visibility"
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between text-xs">
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="rounded border-slate-300"
                />
                <span>{t.auth.rememberMe}</span>
              </label>
              <button
                type="button"
                onClick={() => setForgotMode(true)}
                className="text-[#1264D8] dark:text-[#16B8E8] hover:underline font-medium"
              >
                {t.auth.forgotPassword}
              </button>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2.5 rounded-lg bg-[#1264D8] hover:bg-[#0F53B6] disabled:opacity-60 text-white text-sm font-semibold transition-colors"
            >
              {submitting ? t.common.loading : t.auth.signIn}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
