import React, { useEffect, useRef, useState } from 'react';
import {
  ConfirmationResult,
  RecaptchaVerifier,
  signInWithPhoneNumber,
} from 'firebase/auth';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Mail,
  Phone,
  ShieldCheck,
  Truck,
  UserCheck,
  Wrench,
  X,
} from 'lucide-react';
import { auth } from '../../firebase';
import { useApp } from '../store';
import { isRtlLanguage } from '../i18n';
import { LanguageSwitcher } from './LanguageSwitcher';
import { MotorxiaLogo } from './Brand';

type ForgotChannel = 'email' | 'phone';
type LoginMode = 'admin' | 'employee';

const toE164Phone = (raw: string): string => {
  const digits = raw.replace(/[^\d]/g, '');
  if (!digits) return '';
  if (digits.startsWith('00212')) {
    return `+${digits.slice(2)}`;
  }
  if (digits.length === 10 && digits.startsWith('0')) {
    return `+212${digits.slice(1)}`;
  }
  if (digits.startsWith('212')) {
    return `+${digits}`;
  }
  return `+${digits}`;
};

export const LoginScreen: React.FC = () => {
  const {
    adminEmail,
    loginAsAdmin,
    loginAsEmployee,
    loginWithFirebaseUser,
    sendFirebasePasswordReset,
    language,
    t,
  } = useApp();

  // Main login state
  const [loginMode, setLoginMode] = useState<LoginMode>('admin');
  const [email, setEmail] = useState<string>(adminEmail || '');
  const [password, setPassword] = useState<string>('');
  const [employeeEmail, setEmployeeEmail] = useState<string>('');
  const [employeeCode, setEmployeeCode] = useState<string>('');
  const [showEmployeePin, setShowEmployeePin] = useState<boolean>(false);
  const [showPassword, setShowPassword] = useState<boolean>(false);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [error, setError] = useState<string>('');

  // Forgot password / Firebase Phone Auth modal state
  const [forgotOpen, setForgotOpen] = useState<boolean>(false);
  const [forgotChannel, setForgotChannel] = useState<ForgotChannel>('email');
  const [forgotEmail, setForgotEmail] = useState<string>('');
  const [forgotPhone, setForgotPhone] = useState<string>('');
  const [smsCode, setSmsCode] = useState<string>('');
  const [smsSent, setSmsSent] = useState<boolean>(false);
  const [confirmationResult, setConfirmationResult] = useState<ConfirmationResult | null>(null);
  const [forgotBusy, setForgotBusy] = useState<boolean>(false);
  const [forgotError, setForgotError] = useState<string>('');
  const [forgotSuccess, setForgotSuccess] = useState<string>('');

  const recaptchaRef = useRef<RecaptchaVerifier | null>(null);
  const recaptchaContainerRef = useRef<HTMLDivElement | null>(null);

  const isArabic = isRtlLanguage(language);

  const cleanupRecaptcha = () => {
    if (recaptchaRef.current) {
      try {
        recaptchaRef.current.clear();
      } catch {
        // Ignore clear error if already unmounted
      }
      recaptchaRef.current = null;
    }
    if (recaptchaContainerRef.current) {
      recaptchaContainerRef.current.innerHTML = '';
    }
  };

  useEffect(() => {
    return () => {
      cleanupRecaptcha();
    };
  }, []);

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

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
      setError(res.error || 'Email ou mot de passe incorrect');
    }
  };

  const handleEmployeeLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    const cleanEmail = employeeEmail.trim();
    const cleanCode = employeeCode.trim();
    if (!cleanEmail) {
      setError('Veuillez entrer votre Email.');
      return;
    }
    if (!cleanCode) {
      setError('Veuillez entrer votre Code PIN.');
      return;
    }

    setSubmitting(true);
    const res = await loginAsEmployee(cleanEmail, cleanCode);
    setSubmitting(false);

    if (!res.ok) {
      setError(res.error || 'Email ou Code PIN incorrect.');
    }
  };

  const openForgotModal = (channel: ForgotChannel = 'email') => {
    cleanupRecaptcha();
    setForgotChannel(channel);
    setForgotEmail(email.trim());
    setForgotPhone('');
    setSmsCode('');
    setSmsSent(false);
    setConfirmationResult(null);
    setForgotError('');
    setForgotSuccess('');
    setForgotBusy(false);
    setForgotOpen(true);
  };

  const closeForgotModal = () => {
    cleanupRecaptcha();
    setForgotOpen(false);
    setSmsSent(false);
    setSmsCode('');
    setConfirmationResult(null);
    setForgotError('');
    setForgotSuccess('');
    setForgotBusy(false);
  };

  const switchForgotChannel = (channel: ForgotChannel) => {
    cleanupRecaptcha();
    setForgotChannel(channel);
    setForgotError('');
    setForgotSuccess('');
    setSmsSent(false);
    setSmsCode('');
    setConfirmationResult(null);
  };

  const handleForgotEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setForgotError('');
    setForgotSuccess('');

    const cleanEmail = forgotEmail.trim();
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setForgotError('Veuillez entrer un Email valide.');
      return;
    }

    setForgotBusy(true);
    const res = await sendFirebasePasswordReset(cleanEmail);
    setForgotBusy(false);

    if (!res.ok) {
      setForgotError(res.error || 'Impossible d’envoyer le lien de réinitialisation.');
      return;
    }

    setForgotSuccess('Un lien de réinitialisation a été envoyé à votre email');
  };

  const handleSendSms = async (e: React.FormEvent) => {
    e.preventDefault();
    setForgotError('');
    setForgotSuccess('');

    const e164 = toE164Phone(forgotPhone);
    const digitsOnly = e164.replace(/[^\d]/g, '');
    if (digitsOnly.length < 10 || digitsOnly.length > 15) {
      setForgotError('Veuillez entrer un numéro valide (ex : 0659860922 ou +212659860922).');
      return;
    }
    setForgotPhone(e164);

    if (!recaptchaContainerRef.current) {
      setForgotError('Vérification reCAPTCHA indisponible. Réessayez.');
      return;
    }

    setForgotBusy(true);
    try {
      cleanupRecaptcha();
      const verifier = new RecaptchaVerifier(auth, recaptchaContainerRef.current, {
        size: 'invisible',
      });
      recaptchaRef.current = verifier;
      const result = await signInWithPhoneNumber(auth, e164, verifier);
      setConfirmationResult(result);
      setSmsSent(true);
      setSmsCode('');
      setForgotSuccess('Un code SMS a été envoyé à votre numéro.');
    } catch (err: any) {
      cleanupRecaptcha();
      const code = typeof err?.code === 'string' ? err.code : '';
      if (code === 'auth/operation-not-allowed') {
        setForgotError(
          'Activez « Phone » dans la console Firebase (Authentication → Sign-in method) puis réessayez.'
        );
      } else if (code === 'auth/invalid-phone-number') {
        setForgotError('Numéro de téléphone invalide (ex : +212659860922).');
      } else if (code === 'auth/too-many-requests') {
        setForgotError('Trop de demandes SMS. Patientez quelques minutes.');
      } else if (code === 'auth/billing-not-enabled') {
        setForgotError(
          'Pour les SMS réels Firebase, activez la facturation Blaze ou utilisez un numéro de test dans Firebase Console.'
        );
      } else if (code === 'auth/unauthorized-domain' || code === 'auth/captcha-check-failed') {
        setForgotError(
          'Ajoutez le domaine de l’application dans Firebase Console (Authentication → Settings → Authorized domains).'
        );
      } else {
        setForgotError('Impossible d’envoyer le code SMS pour le moment.');
      }
    } finally {
      setForgotBusy(false);
    }
  };

  const handleVerifySms = async (e: React.FormEvent) => {
    e.preventDefault();
    setForgotError('');

    if (!confirmationResult) {
      setForgotError('Veuillez d’abord demander un code SMS.');
      return;
    }
    const cleanCode = smsCode.trim();
    if (!/^\d{6}$/.test(cleanCode)) {
      setForgotError('Veuillez entrer le code SMS à 6 chiffres.');
      return;
    }

    setForgotBusy(true);
    try {
      const cred = await confirmationResult.confirm(cleanCode);
      const res = loginWithFirebaseUser(cred.user);
      if (!res.ok) {
        setForgotError(res.error || 'Connexion SMS impossible.');
        return;
      }
      closeForgotModal();
    } catch (err: any) {
      const code = typeof err?.code === 'string' ? err.code : '';
      if (code === 'auth/invalid-verification-code' || code === 'auth/code-expired') {
        setForgotError('Code SMS incorrect ou expiré.');
      } else {
        setForgotError('Code incorrect');
      }
    } finally {
      setForgotBusy(false);
    }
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

          {/* Mode Switcher: ADMIN / EMPLOYÉ */}
          <div className="grid grid-cols-2 gap-2 p-1.5 rounded-xl bg-[#F2F6FC] border border-[#D6E2F0] mb-6">
            <button
              type="button"
              onClick={() => {
                setLoginMode('admin');
                setError('');
              }}
              className={`py-2.5 px-3 rounded-lg text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer transition-all ${
                loginMode === 'admin'
                  ? 'bg-[#1A3A7A] text-white shadow-sm'
                  : 'text-[#5A6B7A] hover:text-[#1A3A7A]'
              }`}
            >
              <ShieldCheck className="w-4 h-4 shrink-0" />
              <span>ADMIN</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setLoginMode('employee');
                setError('');
              }}
              className={`py-2.5 px-3 rounded-lg text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer transition-all ${
                loginMode === 'employee'
                  ? 'bg-[#FF7A00] text-white shadow-sm'
                  : 'text-[#5A6B7A] hover:text-[#FF7A00]'
              }`}
            >
              <UserCheck className="w-4 h-4 shrink-0" />
              <span>EMPLOYÉ</span>
            </button>
          </div>

          {loginMode === 'admin' ? (
            <form onSubmit={handleLoginSubmit} className="space-y-4">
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

              <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2 pt-1 text-sm">
                <button
                  type="button"
                  onClick={() => openForgotModal('email')}
                  className="font-semibold text-[#1A3A7A] hover:text-[#0F2A4A] hover:underline cursor-pointer transition-colors"
                >
                  Mot de passe oublié ?
                </button>
                <span className="text-[#CBD5E1]">•</span>
                <button
                  type="button"
                  onClick={() => openForgotModal('phone')}
                  className="font-semibold text-[#FF7A00] hover:text-[#E86E00] hover:underline cursor-pointer transition-colors inline-flex items-center gap-1"
                >
                  <Phone className="w-3.5 h-3.5" />
                  <span>Connexion SMS</span>
                </button>
              </div>
            </form>
          ) : (
            <form onSubmit={handleEmployeeLoginSubmit} className="space-y-4">
              <div>
                <label
                  htmlFor="mx-employee-email"
                  className="flex items-center gap-2 text-xs font-semibold text-[#1A3A7A] uppercase mb-2"
                >
                  <Mail className="w-4 h-4 text-[#FF7A00]" />
                  <span>EMAIL</span>
                </label>
                <input
                  id="mx-employee-email"
                  type="email"
                  autoComplete="email"
                  value={employeeEmail}
                  onChange={(e) => {
                    setError('');
                    setEmployeeEmail(e.target.value);
                  }}
                  placeholder="employe@belhajsud.ma"
                  dir="ltr"
                  className="w-full bg-[#FFFFFF] border-2 border-[#D6E2F0] focus:border-[#FF7A00] rounded-xl px-4 py-3.5 text-sm font-medium text-[#0F2A4A] outline-none focus:ring-4 focus:ring-[#FF7A00]/15 transition-all"
                />
              </div>

              <div>
                <label
                  htmlFor="mx-employee-code"
                  className="flex items-center gap-2 text-xs font-semibold text-[#1A3A7A] uppercase mb-2"
                >
                  <KeyRound className="w-4 h-4 text-[#FF7A00]" />
                  <span>CODE PIN</span>
                </label>
                <div className="bg-[#FFFFFF] border-2 border-[#D6E2F0] focus-within:border-[#FF7A00] rounded-xl flex items-center px-4 py-3.5 focus-within:ring-4 focus-within:ring-[#FF7A00]/15 transition-all">
                  <input
                    id="mx-employee-code"
                    type={showEmployeePin ? 'text' : 'password'}
                    autoComplete="off"
                    value={employeeCode}
                    onChange={(e) => {
                      setError('');
                      setEmployeeCode(e.target.value.toUpperCase());
                    }}
                    placeholder="Ex : 2222 ou EMP-001"
                    dir="ltr"
                    className="w-full border-none outline-none bg-transparent text-base font-bold tracking-[0.12em] text-[#0F2A4A]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowEmployeePin((v) => !v)}
                    aria-label={showEmployeePin ? 'Masquer' : 'Afficher'}
                    className="text-[#64748B] hover:text-[#FF7A00] p-1 shrink-0 cursor-pointer"
                  >
                    {showEmployeePin ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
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
                className="w-full cursor-pointer disabled:opacity-60 bg-[#FF7A00] hover:bg-[#E86E00] text-white text-base font-bold py-4 rounded-xl flex items-center justify-center gap-2.5 shadow-[0_10px_24px_rgba(255,122,0,0.22)] active:scale-[0.99] transition-all mt-2"
              >
                <span>
                  {submitting
                    ? t('Connexion...', 'جاري الدخول...', 'Signing in...')
                    : 'Connexion Employé'}
                </span>
                {isArabic ? <ArrowLeft className="w-5 h-5" /> : <ArrowRight className="w-5 h-5" />}
              </button>
            </form>
          )}
        </div>
      </section>

      {/* Firebase Auth Modal: Email Reset + Phone SMS Auth */}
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
                  {forgotChannel === 'email' ? 'Mot de passe oublié ?' : 'Connexion par SMS'}
                </h3>
                <p className="text-xs text-[#64748B] mt-0.5">
                  {forgotChannel === 'email'
                    ? 'Recevez un lien de réinitialisation par Email.'
                    : 'Recevez un code SMS Firebase sur votre téléphone.'}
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

            {/* Two Options Switcher: Email / Téléphone */}
            <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-[#F2F6FC] border border-[#D6E2F0]">
              <button
                type="button"
                onClick={() => switchForgotChannel('email')}
                className={`py-2.5 px-3 rounded-lg text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-all ${
                  forgotChannel === 'email'
                    ? 'bg-[#1A3A7A] text-white shadow-sm'
                    : 'text-[#5A6B7A] hover:text-[#1A3A7A]'
                }`}
              >
                <Mail className="w-3.5 h-3.5 shrink-0" />
                <span>Email</span>
              </button>

              <button
                type="button"
                onClick={() => switchForgotChannel('phone')}
                className={`py-2.5 px-3 rounded-lg text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-all ${
                  forgotChannel === 'phone'
                    ? 'bg-[#FF7A00] text-white shadow-sm'
                    : 'text-[#5A6B7A] hover:text-[#1A3A7A]'
                }`}
              >
                <Phone className="w-3.5 h-3.5 shrink-0" />
                <span>Téléphone (SMS)</span>
              </button>
            </div>

            {/* Invisible reCAPTCHA mount point for Firebase Phone Auth */}
            <div ref={recaptchaContainerRef} />

            {forgotChannel === 'email' ? (
              forgotSuccess ? (
                <div className="space-y-4">
                  <div className="p-4 rounded-xl bg-[#ECFDF5] border border-[#16A34A]/35 text-[#15803D] text-sm font-semibold flex items-center gap-2.5">
                    <Check className="w-5 h-5 shrink-0" />
                    <span>{forgotSuccess}</span>
                  </div>
                  <button
                    type="button"
                    onClick={closeForgotModal}
                    className="w-full bg-[#1A3A7A] hover:bg-[#0F2A4A] text-white text-sm font-bold py-3.5 rounded-xl cursor-pointer transition-colors"
                  >
                    Retour à la connexion
                  </button>
                </div>
              ) : (
                <form onSubmit={handleForgotEmailSubmit} className="space-y-4">
                  <div>
                    <label
                      htmlFor="mx-forgot-email"
                      className="flex items-center gap-2 text-xs font-semibold text-[#1A3A7A] uppercase mb-2"
                    >
                      <Mail className="w-4 h-4 text-[#FF7A00]" />
                      <span>Email</span>
                    </label>
                    <input
                      id="mx-forgot-email"
                      type="email"
                      autoComplete="email"
                      value={forgotEmail}
                      onChange={(e) => {
                        setForgotError('');
                        setForgotEmail(e.target.value);
                      }}
                      placeholder={adminEmail || 'belhajsudd@gmail.com'}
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
                    {forgotBusy ? 'Envoi en cours...' : 'Envoyer le lien'}
                  </button>
                </form>
              )
            ) : (
              <div className="space-y-4">
                <form onSubmit={handleSendSms} className="space-y-4">
                  <div>
                    <label
                      htmlFor="mx-forgot-phone"
                      className="flex items-center gap-2 text-xs font-semibold text-[#1A3A7A] uppercase mb-2"
                    >
                      <Phone className="w-4 h-4 text-[#FF7A00]" />
                      <span>Numéro de téléphone</span>
                    </label>
                    <input
                      id="mx-forgot-phone"
                      type="tel"
                      inputMode="tel"
                      autoComplete="tel"
                      value={forgotPhone}
                      onChange={(e) => {
                        setForgotError('');
                        setForgotSuccess('');
                        setForgotPhone(e.target.value);
                        if (smsSent) {
                          setSmsSent(false);
                          setSmsCode('');
                          setConfirmationResult(null);
                        }
                      }}
                      onBlur={() => {
                        const normalized = toE164Phone(forgotPhone);
                        if (normalized) setForgotPhone(normalized);
                      }}
                      placeholder="+212659860922"
                      dir="ltr"
                      className="w-full bg-white border-2 border-[#D6E2F0] focus:border-[#FF7A00] rounded-xl px-4 py-3 text-sm font-medium text-[#0F2A4A] outline-none focus:ring-4 focus:ring-[#FF7A00]/15 transition-all"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={forgotBusy}
                    className="w-full bg-[#1A3A7A] hover:bg-[#0F2A4A] disabled:opacity-60 text-white text-sm font-bold py-3.5 rounded-xl cursor-pointer transition-colors"
                  >
                    {forgotBusy && !smsSent
                      ? 'Envoi SMS...'
                      : smsSent
                        ? 'Renvoyer le code SMS'
                        : 'Envoyer le code SMS'}
                  </button>
                </form>

                {forgotSuccess && (
                  <div className="px-3.5 py-2.5 rounded-xl bg-[#ECFDF5] border border-[#16A34A]/35 text-[#15803D] text-xs font-semibold flex items-center gap-2">
                    <Check className="w-4 h-4 shrink-0" />
                    <span>{forgotSuccess}</span>
                  </div>
                )}

                {smsSent && (
                  <form onSubmit={handleVerifySms} className="space-y-4 pt-3 border-t border-[#E2EAF4]">
                    <div>
                      <label
                        htmlFor="mx-sms-code"
                        className="flex items-center gap-2 text-xs font-semibold text-[#1A3A7A] uppercase mb-2"
                      >
                        <KeyRound className="w-4 h-4 text-[#FF7A00]" />
                        <span>CODE SMS REÇU</span>
                      </label>
                      <input
                        id="mx-sms-code"
                        type="text"
                        inputMode="numeric"
                        autoComplete="one-time-code"
                        maxLength={6}
                        value={smsCode}
                        onChange={(e) => {
                          setForgotError('');
                          setSmsCode(e.target.value.replace(/\D/g, '').slice(0, 6));
                        }}
                        placeholder="123456"
                        dir="ltr"
                        className="w-full bg-white border-2 border-[#1A3A7A] focus:border-[#FF7A00] rounded-xl px-4 py-3 text-center text-lg font-bold tracking-[0.25em] text-[#0F2A4A] outline-none focus:ring-4 focus:ring-[#FF7A00]/15 transition-all"
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={forgotBusy}
                      className="w-full bg-[#FF7A00] hover:bg-[#E86E00] disabled:opacity-60 text-white text-sm font-bold py-3.5 rounded-xl cursor-pointer transition-colors"
                    >
                      {forgotBusy ? 'Vérification...' : 'Vérifier et entrer'}
                    </button>
                  </form>
                )}

                {forgotError && (
                  <p className="text-xs text-[#C2410C] font-semibold bg-[#FFF4E8] border border-[#FF7A00]/35 rounded-xl py-2.5 px-3">
                    {forgotError}
                  </p>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
