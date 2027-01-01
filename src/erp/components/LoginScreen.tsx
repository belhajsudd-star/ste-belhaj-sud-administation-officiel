import React, { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Mail,
  ShieldCheck,
  Truck,
  Wrench,
  X,
} from 'lucide-react';
import { useApp } from '../store';
import { isRtlLanguage } from '../i18n';
import { LanguageSwitcher } from './LanguageSwitcher';
import { MotorxiaLogo } from './Brand';

type ForgotStep = 'target' | 'code' | 'reset';

const normalizeWhatsAppPhone = (raw: string): string => {
  let digits = raw.replace(/[^\d]/g, '');
  if (digits.startsWith('00212')) {
    digits = digits.slice(2);
  } else if (digits.length === 10 && digits.startsWith('0')) {
    digits = `212${digits.slice(1)}`;
  }
  return digits;
};

export const LoginScreen: React.FC = () => {
  const {
    adminEmail,
    loginAsAdmin,
    sendAdminForgotCode,
    verifyAdminForgotCode,
    resetAdminForgotPassword,
    language,
    t,
  } = useApp();

  // Main login state
  const [email, setEmail] = useState<string>(adminEmail || '');
  const [password, setPassword] = useState<string>('');
  const [showPassword, setShowPassword] = useState<boolean>(false);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [error, setError] = useState<string>('');
  const [successMessage, setSuccessMessage] = useState<string>('');

  // Forgot password modal state
  const [forgotOpen, setForgotOpen] = useState<boolean>(false);
  const [forgotStep, setForgotStep] = useState<ForgotStep>('target');
  const [forgotTarget, setForgotTarget] = useState<string>('');
  const [forgotEmail, setForgotEmail] = useState<string>('');
  const [forgotPhone, setForgotPhone] = useState<string>('');
  const [forgotCode, setForgotCode] = useState<string>('');
  const [forgotResetToken, setForgotResetToken] = useState<string>('');
  const [forgotNewPassword, setForgotNewPassword] = useState<string>('');
  const [forgotConfirmPassword, setForgotConfirmPassword] = useState<string>('');
  const [showForgotNew, setShowForgotNew] = useState<boolean>(false);
  const [forgotBusy, setForgotBusy] = useState<boolean>(false);
  const [forgotError, setForgotError] = useState<string>('');

  const isArabic = isRtlLanguage(language);

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccessMessage('');

    const cleanEmail = email.trim();
    if (!cleanEmail) {
      setError('Veuillez entrer votre Email Admin.');
      return;
    }
    if (!password) {
      setError('Veuillez entrer votre Code Admin / Mot de passe.');
      return;
    }

    setSubmitting(true);
    const res = await loginAsAdmin(cleanEmail, password);
    setSubmitting(false);

    if (!res.ok) {
      setError(res.error || 'Code incorrect');
    }
  };

  const openForgotModal = () => {
    setForgotTarget(email.trim());
    setForgotEmail('');
    setForgotPhone('');
    setForgotCode('');
    setForgotResetToken('');
    setForgotNewPassword('');
    setForgotConfirmPassword('');
    setShowForgotNew(false);
    setForgotError('');
    setForgotStep('target');
    setForgotOpen(true);
  };

  const closeForgotModal = () => {
    setForgotOpen(false);
    setForgotError('');
    setForgotBusy(false);
  };

  const handleForgotSend = async (e: React.FormEvent) => {
    e.preventDefault();
    setForgotError('');

    const raw = forgotTarget.trim();
    if (!raw) {
      setForgotError('Entrez votre Email ou votre Numéro WhatsApp.');
      return;
    }

    let preparedTarget = raw;
    if (!raw.includes('@')) {
      const normalized = normalizeWhatsAppPhone(raw);
      if (normalized.length < 8 || normalized.length > 15) {
        setForgotError('Veuillez entrer un numéro WhatsApp valide (ex: 212659860922).');
        return;
      }
      preparedTarget = normalized;
      setForgotTarget(normalized);
    }

    setForgotBusy(true);
    const res = await sendAdminForgotCode(preparedTarget);
    setForgotBusy(false);

    if (!res.ok) {
      setForgotError(res.error || 'Impossible d’envoyer le code.');
      return;
    }

    setForgotEmail(res.email || (preparedTarget.includes('@') ? preparedTarget.toLowerCase() : ''));
    setForgotPhone(res.phone || (!preparedTarget.includes('@') ? preparedTarget : ''));
    setForgotCode('');
    setForgotStep('code');
  };

  const handleForgotVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    setForgotError('');

    const cleanCode = forgotCode.trim();
    if (!cleanCode) {
      setForgotError('Code incorrect');
      return;
    }

    setForgotBusy(true);
    const res = await verifyAdminForgotCode(forgotTarget.trim(), forgotEmail, forgotPhone, cleanCode);
    setForgotBusy(false);

    if (!res.ok || !res.resetToken) {
      setForgotError(res.error || 'Code incorrect');
      return;
    }

    setForgotResetToken(res.resetToken);
    setForgotNewPassword('');
    setForgotConfirmPassword('');
    setForgotStep('reset');
  };

  const handleForgotReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setForgotError('');

    if (forgotNewPassword.trim().length < 4) {
      setForgotError('Le nouveau mot de passe doit contenir au moins 4 caractères.');
      return;
    }
    if (forgotNewPassword.trim() !== forgotConfirmPassword.trim()) {
      setForgotError('Les mots de passe ne correspondent pas.');
      return;
    }

    setForgotBusy(true);
    const res = await resetAdminForgotPassword(
      forgotResetToken,
      forgotNewPassword.trim(),
      forgotConfirmPassword.trim()
    );
    setForgotBusy(false);

    if (!res.ok) {
      setForgotError(res.error || 'Erreur lors de la sauvegarde.');
      return;
    }

    setForgotOpen(false);
    setPassword('');
    setError('');
    setSuccessMessage('Mot de passe changé, connectez-vous avec le nouveau code');
  };

  return (
    <div
      dir="ltr"
      className="min-h-[100dvh] w-full flex flex-col lg:flex-row bg-[#FFFFFF] overflow-x-hidden"
    >
      {/* Left 50%: Clean corporate white brand showcase */}
      <section className="w-full lg:w-1/2 min-h-[380px] lg:min-h-[100dvh] bg-[#FFFFFF] border-b lg:border-b-0 lg:border-r border-[#D6E2F0] flex flex-col justify-between items-center text-center px-8 py-12 lg:px-16 lg:py-16">
        <div className="w-full flex items-center justify-between text-xs font-semibold text-[#64748B]">
          <span className="text-[#1A3A7A]">STE BELHAJ SUD</span>
          <span>{t('Maroc', 'المغرب', 'Morocco')}</span>
        </div>

        {/* Center Brand Identity with big transparent logo */}
        <div className="flex flex-col items-center max-w-md my-8 lg:my-0 space-y-6">
          <div className="flex justify-center">
            <MotorxiaLogo centered large />
          </div>

          <div className="space-y-2.5 text-center">
            <h1 className="text-[28px] font-bold text-[#0F2A4A] leading-[1.5] text-center">
              STE BELHAJ SUD
            </h1>
            <p className="text-[14px] text-[#5A6B7A] font-normal">
              {t(
                'La puissance au service de votre route',
                'القوة في خدمة طريقك',
                'Power at the service of your road'
              )}
            </p>
          </div>

          {/* 3 Clean Trust Badges */}
          <div className="w-full pt-8 mt-2 border-t border-[#E2EAF4] grid grid-cols-1 sm:grid-cols-3 gap-6">
            <div className="flex flex-col items-center gap-2 text-center">
              <div className="w-10 h-10 rounded-full bg-[#F2F6FC] border border-[#1A3A7A]/20 flex items-center justify-center text-[#FF7A00]">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <span className="text-xs font-semibold text-[#1A3A7A] whitespace-nowrap">
                {t('Qualité Certifiée', 'جودة معتمدة', 'Certified Quality')}
              </span>
            </div>

            <div className="flex flex-col items-center gap-2 text-center">
              <div className="w-10 h-10 rounded-full bg-[#F2F6FC] border border-[#1A3A7A]/20 flex items-center justify-center text-[#FF7A00]">
                <Truck className="w-5 h-5" />
              </div>
              <span className="text-xs font-semibold text-[#1A3A7A] whitespace-nowrap">
                {t('Livraison Rapide', 'توصيل سريع', 'Fast Delivery')}
              </span>
            </div>

            <div className="flex flex-col items-center gap-2 text-center">
              <div className="w-10 h-10 rounded-full bg-[#F2F6FC] border border-[#1A3A7A]/20 flex items-center justify-center text-[#FF7A00]">
                <Wrench className="w-5 h-5" />
              </div>
              <span className="text-xs font-semibold text-[#1A3A7A] whitespace-nowrap">
                {t('Service Pro', 'خدمة احترافية', 'Pro Service')}
              </span>
            </div>
          </div>
        </div>

        <p className="text-xs text-[#64748B]">
          © {new Date().getFullYear()} STE BELHAJ SUD —{' '}
          {t(
            'Distribution officielle lubrifiants',
            'التوزيع الرسمي للزيوت ومواد التشحيم',
            'Official lubricants distribution'
          )}
        </p>
      </section>

      {/* Right 50%: Clean light blue-grey #F2F6FC with wide rounded white card */}
      <section
        dir={isArabic ? 'rtl' : 'ltr'}
        className="relative w-full lg:w-1/2 min-h-[600px] lg:min-h-[100dvh] bg-[#F2F6FC] flex flex-col justify-center items-center px-5 py-12 sm:px-10 lg:px-14"
      >
        {/* Language dropdown top-end */}
        <div className="absolute top-6 end-6 z-20">
          <LanguageSwitcher compact align={isArabic ? 'left' : 'right'} />
        </div>

        {/* Wide White Login Card */}
        <div className="w-full max-w-[520px] bg-[#FFFFFF] rounded-[20px] shadow-[0_18px_45px_rgba(26,58,122,0.1)] border border-[#E2EAF4] p-8 sm:p-11">
          <div className="text-center mb-6">
            <h2 className="text-[20px] font-bold text-[#0F2A4A] leading-[1.4] text-start">
              {t('Connexion', 'تسجيل الدخول', 'Sign In')}
            </h2>
            <p className="text-sm text-[#64748B] mt-1.5 text-start">
              {t(
                'Accédez au stock unique partagé STE BELHAJ SUD.',
                'ادخل إلى المخزون الموحد والمشترك لـ STE BELHAJ SUD.',
                'Access the shared STE BELHAJ SUD inventory.'
              )}
            </p>
          </div>

          <form onSubmit={handleLoginSubmit} className="space-y-4">
            {successMessage && (
              <div className="px-3.5 py-2.5 rounded-xl bg-[#ECFDF5] border border-[#16A34A]/35 text-[#15803D] text-xs font-bold flex items-center gap-2">
                <Check className="w-4 h-4 shrink-0" />
                <span>{successMessage}</span>
              </div>
            )}

            <div>
              <label
                htmlFor="mx-admin-email"
                className="flex items-center gap-2 text-xs font-semibold text-[#1A3A7A] uppercase mb-2"
              >
                <Mail className="w-4 h-4 text-[#FF7A00]" />
                <span>EMAIL ADMIN</span>
              </label>
              <input
                id="mx-admin-email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => {
                  setError('');
                  setEmail(e.target.value);
                }}
                placeholder={adminEmail || 'belhajsudd@gmail.com'}
                dir="ltr"
                className="w-full bg-[#FFFFFF] border-2 border-[#D6E2F0] focus:border-[#1A3A7A] rounded-xl px-4 py-3.5 text-sm font-medium text-[#0F2A4A] outline-none focus:ring-4 focus:ring-[#1A3A7A]/10 transition-all"
              />
            </div>

            <div>
              <label
                htmlFor="mx-admin-password"
                className="flex items-center gap-2 text-xs font-semibold text-[#1A3A7A] uppercase mb-2"
              >
                <Lock className="w-4 h-4 text-[#FF7A00]" />
                <span>CODE ADMIN / MOT DE PASSE</span>
              </label>
              <div className="bg-[#FFFFFF] border-2 border-[#D6E2F0] focus-within:border-[#1A3A7A] rounded-xl flex items-center px-4 py-3.5 focus-within:ring-4 focus-within:ring-[#1A3A7A]/10 transition-all">
                <input
                  id="mx-admin-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => {
                    setError('');
                    setPassword(e.target.value);
                  }}
                  placeholder="••••••••"
                  dir="ltr"
                  className="w-full border-none outline-none bg-transparent text-sm font-medium text-[#0F2A4A]"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Masquer' : 'Afficher'}
                  className="text-[#64748B] hover:text-[#1A3A7A] p-1 shrink-0 cursor-pointer"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {error && (
              <p className="text-xs text-[#C2410C] font-semibold bg-[#FFF4E8] border border-[#FF7A00]/35 rounded-xl py-2.5 px-3.5">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full cursor-pointer disabled:opacity-60 bg-[#1A3A7A] hover:bg-[#0F2A4A] text-white text-base font-bold py-4 rounded-xl flex items-center justify-center gap-2.5 shadow-[0_10px_24px_rgba(26,58,122,0.22)] active:scale-[0.99] transition-all mt-2"
            >
              <span>
                {submitting
                  ? t('Connexion...', 'جاري الدخول...', 'Signing in...')
                  : 'Connexion Admin'}
              </span>
              {isArabic ? <ArrowLeft className="w-5 h-5" /> : <ArrowRight className="w-5 h-5" />}
            </button>

            <div className="text-center pt-1">
              <button
                type="button"
                onClick={openForgotModal}
                className="text-sm font-semibold text-[#1A3A7A] hover:text-[#0F2A4A] hover:underline cursor-pointer transition-colors"
              >
                Mot de passe oublié ?
              </button>
            </div>
          </form>
        </div>
      </section>

      {/* Admin Forgot Password Modal (Email / WhatsApp OTP -> Verify -> New Password) */}
      {forgotOpen && (
        <div
          dir={isArabic ? 'rtl' : 'ltr'}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F2A4A]/45 backdrop-blur-[2px] p-4"
          onClick={closeForgotModal}
        >
          <div
            className="w-full max-w-[440px] bg-white rounded-[20px] shadow-[0_24px_60px_rgba(15,42,74,0.28)] border border-[#E2EAF4] p-6 sm:p-7 space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-[18px] font-bold text-[#0F2A4A]">
                  Mot de passe oublié ?
                </h3>
                <p className="text-xs text-[#64748B] mt-0.5">
                  {forgotStep === 'target' && 'Entrez votre Email ou votre Numéro WhatsApp'}
                  {forgotStep === 'code' && 'Entrez le code reçu par Email ou WhatsApp'}
                  {forgotStep === 'reset' && 'Choisissez votre nouveau mot de passe Admin'}
                </p>
              </div>
              <button
                type="button"
                onClick={closeForgotModal}
                aria-label="Fermer"
                className="w-8 h-8 rounded-lg bg-[#F2F6FC] hover:bg-[#E2EAF4] text-[#0F2A4A] flex items-center justify-center cursor-pointer transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-3 gap-2">
              {[
                { key: 'target' as const, label: '1. Envoi' },
                { key: 'code' as const, label: '2. Code' },
                { key: 'reset' as const, label: '3. Nouveau' },
              ].map((s, idx) => {
                const currentIdx = forgotStep === 'target' ? 0 : forgotStep === 'code' ? 1 : 2;
                const active = idx === currentIdx;
                const done = idx < currentIdx;
                return (
                  <div
                    key={s.key}
                    className={`rounded-lg py-1.5 text-center text-[11px] font-bold border ${
                      active
                        ? 'bg-[#1A3A7A] border-[#1A3A7A] text-white'
                        : done
                          ? 'bg-[#EEF2F7] border-[#1A3A7A]/30 text-[#1A3A7A]'
                          : 'bg-[#F8FAFC] border-[#E2EAF4] text-[#94A3B8]'
                    }`}
                  >
                    {s.label}
                  </div>
                );
              })}
            </div>

            {forgotStep === 'target' && (
              <form onSubmit={handleForgotSend} className="space-y-4">
                <div>
                  <label
                    htmlFor="mx-forgot-target"
                    className="block text-xs font-semibold text-[#1A3A7A] uppercase mb-2"
                  >
                    Email ou Téléphone
                  </label>
                  <input
                    id="mx-forgot-target"
                    type="text"
                    value={forgotTarget}
                    onChange={(e) => {
                      setForgotError('');
                      setForgotTarget(e.target.value);
                    }}
                    onBlur={() => {
                      const raw = forgotTarget.trim();
                      if (raw && !raw.includes('@')) {
                        const normalized = normalizeWhatsAppPhone(raw);
                        if (normalized) setForgotTarget(normalized);
                      }
                    }}
                    placeholder="belhajsudd@gmail.com ou 0659860922"
                    dir="ltr"
                    className="w-full bg-white border-2 border-[#D6E2F0] focus:border-[#1A3A7A] rounded-xl px-4 py-3 text-sm font-medium text-[#0F2A4A] outline-none focus:ring-4 focus:ring-[#1A3A7A]/10 transition-all"
                  />
                </div>

                {forgotError && (
                  <p className="text-xs text-[#C2410C] font-semibold bg-[#FFF4E8] border border-[#FF7A00]/35 rounded-xl py-2.5 px-3">
                    {forgotError}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={forgotBusy}
                  className="w-full bg-[#1A3A7A] hover:bg-[#0F2A4A] disabled:opacity-60 text-white text-sm font-bold py-3.5 rounded-xl cursor-pointer transition-colors"
                >
                  {forgotBusy ? 'Envoi en cours...' : 'Envoyer le code'}
                </button>
              </form>
            )}

            {forgotStep === 'code' && (
              <form onSubmit={handleForgotVerify} className="space-y-4">
                <div className="px-3.5 py-2.5 rounded-xl bg-[#F2F6FC] border border-[#D6E2F0] text-xs font-semibold text-[#1A3A7A]">
                  Entrez le code reçu par Email ou WhatsApp
                </div>

                <div>
                  <label
                    htmlFor="mx-forgot-code"
                    className="flex items-center gap-1.5 text-xs font-semibold text-[#1A3A7A] uppercase mb-2"
                  >
                    <KeyRound className="w-3.5 h-3.5 text-[#FF7A00]" />
                    <span>CODE DE CONFIRMATION</span>
                  </label>
                  <input
                    id="mx-forgot-code"
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    value={forgotCode}
                    onChange={(e) => {
                      setForgotError('');
                      setForgotCode(e.target.value);
                    }}
                    placeholder="123456"
                    dir="ltr"
                    className="w-full bg-white border-2 border-[#D6E2F0] focus:border-[#1A3A7A] rounded-xl px-4 py-3 text-center text-lg font-bold tracking-[0.25em] text-[#0F2A4A] outline-none focus:ring-4 focus:ring-[#1A3A7A]/10 transition-all"
                  />
                </div>

                {forgotError && (
                  <p className="text-xs text-[#C2410C] font-semibold bg-[#FFF4E8] border border-[#FF7A00]/35 rounded-xl py-2.5 px-3">
                    {forgotError}
                  </p>
                )}

                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setForgotError('');
                      setForgotStep('target');
                    }}
                    className="w-1/3 border border-[#D6E2F0] text-[#5A6B7A] hover:bg-[#F2F6FC] text-sm font-semibold py-3 rounded-xl cursor-pointer transition-colors"
                  >
                    Retour
                  </button>
                  <button
                    type="submit"
                    disabled={forgotBusy}
                    className="flex-1 bg-[#1A3A7A] hover:bg-[#0F2A4A] disabled:opacity-60 text-white text-sm font-bold py-3 rounded-xl cursor-pointer transition-colors"
                  >
                    {forgotBusy ? 'Vérification...' : 'Vérifier le code'}
                  </button>
                </div>
              </form>
            )}

            {forgotStep === 'reset' && (
              <form onSubmit={handleForgotReset} className="space-y-4">
                <div>
                  <label
                    htmlFor="mx-forgot-new-password"
                    className="block text-xs font-semibold text-[#1A3A7A] uppercase mb-2"
                  >
                    Nouveau mot de passe
                  </label>
                  <div className="bg-white border-2 border-[#D6E2F0] focus-within:border-[#1A3A7A] rounded-xl flex items-center px-4 py-3 focus-within:ring-4 focus-within:ring-[#1A3A7A]/10 transition-all">
                    <input
                      id="mx-forgot-new-password"
                      type={showForgotNew ? 'text' : 'password'}
                      autoComplete="new-password"
                      value={forgotNewPassword}
                      onChange={(e) => {
                        setForgotError('');
                        setForgotNewPassword(e.target.value);
                      }}
                      placeholder="••••••••"
                      dir="ltr"
                      className="w-full border-none outline-none bg-transparent text-sm font-medium text-[#0F2A4A]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowForgotNew((v) => !v)}
                      aria-label={showForgotNew ? 'Masquer' : 'Afficher'}
                      className="text-[#64748B] hover:text-[#1A3A7A] p-1 shrink-0 cursor-pointer"
                    >
                      {showForgotNew ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="mx-forgot-confirm-password"
                    className="block text-xs font-semibold text-[#1A3A7A] uppercase mb-2"
                  >
                    Confirmer le mot de passe
                  </label>
                  <input
                    id="mx-forgot-confirm-password"
                    type={showForgotNew ? 'text' : 'password'}
                    autoComplete="new-password"
                    value={forgotConfirmPassword}
                    onChange={(e) => {
                      setForgotError('');
                      setForgotConfirmPassword(e.target.value);
                    }}
                    placeholder="••••••••"
                    dir="ltr"
                    className="w-full bg-white border-2 border-[#D6E2F0] focus:border-[#1A3A7A] rounded-xl px-4 py-3 text-sm font-medium text-[#0F2A4A] outline-none focus:ring-4 focus:ring-[#1A3A7A]/10 transition-all"
                  />
                </div>

                {forgotError && (
                  <p className="text-xs text-[#C2410C] font-semibold bg-[#FFF4E8] border border-[#FF7A00]/35 rounded-xl py-2.5 px-3">
                    {forgotError}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={forgotBusy}
                  className="w-full bg-[#1A3A7A] hover:bg-[#0F2A4A] disabled:opacity-60 text-white text-sm font-bold py-3.5 rounded-xl cursor-pointer transition-colors"
                >
                  {forgotBusy ? 'Enregistrement...' : 'Enregistrer le nouveau mot de passe'}
                </button>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
