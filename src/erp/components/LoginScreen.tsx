import React, { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Copy,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Mail,
  ShieldCheck,
  Truck,
  Users,
  Wrench,
  X,
} from 'lucide-react';
import { useApp } from '../store';
import { isRtlLanguage } from '../i18n';
import { LanguageSwitcher } from './LanguageSwitcher';
import { MotorxiaLogo } from './Brand';

type LoginMode = 'admin' | 'employee';

export const LoginScreen: React.FC = () => {
  const {
    adminEmail,
    adminSetupRequired,
    authStatusLoaded,
    setupAdmin,
    loginAsAdmin,
    loginAsEmployee,
    language,
    t,
  } = useApp();

  const [mode, setMode] = useState<LoginMode>('admin');

  // Admin fields
  const [email, setEmail] = useState<string>(adminEmail);
  const [password, setPassword] = useState<string>('');
  const [confirmPassword, setConfirmPassword] = useState<string>('');
  const [showPassword, setShowPassword] = useState(false);

  // Employee fields (2 separate fields: Email + Code)
  const [employeeEmail, setEmployeeEmail] = useState<string>('');
  const [employeeCode, setEmployeeCode] = useState<string>('');

  const [error, setError] = useState<string>('');
  const [submitting, setSubmitting] = useState(false);

  // Admin-only 3-step modal state (UI only; never exposes or overwrites server secrets)
  const [forgotOpen, setForgotOpen] = useState(false);
  const [forgotStep, setForgotStep] = useState<1 | 2 | 3 | 'done'>(1);
  const [forgotTarget, setForgotTarget] = useState('');
  const [forgotGeneratedCode, setForgotGeneratedCode] = useState('');
  const [forgotCodeCopied, setForgotCodeCopied] = useState(false);
  const [forgotCode, setForgotCode] = useState('');
  const [forgotNewPassword, setForgotNewPassword] = useState('');
  const [forgotConfirmPassword, setForgotConfirmPassword] = useState('');
  const [forgotError, setForgotError] = useState('');

  const createLocalTestCode = (): string => {
    const buf = new Uint32Array(1);
    crypto.getRandomValues(buf);
    return String(100000 + (buf[0] % 900000));
  };

  const openForgotModal = () => {
    setForgotTarget(email.trim());
    setForgotGeneratedCode('');
    setForgotCodeCopied(false);
    setForgotCode('');
    setForgotNewPassword('');
    setForgotConfirmPassword('');
    setForgotError('');
    setForgotStep(1);
    setForgotOpen(true);
  };

  const closeForgotModal = () => {
    setForgotOpen(false);
    setForgotError('');
  };

  const handleCopyTestCode = async () => {
    if (!forgotGeneratedCode) return;
    try {
      await navigator.clipboard.writeText(forgotGeneratedCode);
      setForgotCodeCopied(true);
      setTimeout(() => setForgotCodeCopied(false), 1800);
    } catch {
      // Ignore clipboard failure in restricted iframes
    }
  };

  const handleForgotSend = (e: React.FormEvent) => {
    e.preventDefault();
    setForgotError('');
    if (!forgotTarget.trim()) {
      setForgotError(
        t(
          'Veuillez entrer votre Email ou Téléphone.',
          'يرجى إدخال البريد الإلكتروني أو رقم الهاتف.',
          'Please enter your Email or Phone number.'
        )
      );
      return;
    }
    setForgotGeneratedCode(createLocalTestCode());
    setForgotCodeCopied(false);
    setForgotCode('');
    setForgotStep(2);
  };

  const handleForgotVerify = (e: React.FormEvent) => {
    e.preventDefault();
    setForgotError('');
    const clean = forgotCode.trim();
    if (!/^\d{6}$/.test(clean)) {
      setForgotError(
        t(
          'Veuillez entrer un code de confirmation à 6 chiffres.',
          'يرجى إدخال رمز تأكيد مكون من 6 أرقام.',
          'Please enter a 6-digit confirmation code.'
        )
      );
      return;
    }
    if (forgotGeneratedCode && clean !== forgotGeneratedCode) {
      setForgotError('Code de confirmation incorrect.');
      return;
    }
    setForgotStep(3);
  };

  const handleForgotChange = (e: React.FormEvent) => {
    e.preventDefault();
    setForgotError('');
    if (forgotNewPassword.length < 6) {
      setForgotError(
        t(
          'Le nouveau mot de passe doit contenir au moins 6 caractères.',
          'يجب أن تتكون كلمة المرور الجديدة من 6 أحرف على الأقل.',
          'New password must be at least 6 characters.'
        )
      );
      return;
    }
    if (forgotNewPassword !== forgotConfirmPassword) {
      setForgotError(
        t(
          'Les mots de passe ne correspondent pas.',
          'كلمتا المرور غير متطابقتين.',
          'Passwords do not match.'
        )
      );
      return;
    }
    setForgotStep('done');
  };

  const isArabic = isRtlLanguage(language);

  const handleAdminSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const cleanEmail = email.trim();
    if (!cleanEmail) {
      setError(t('Veuillez entrer votre email Admin.', 'المرجو إدخال بريد الإدارة.', 'Please enter your Admin email.'));
      return;
    }
    if (adminSetupRequired) {
      if (password.length < 6) {
        setError(
          t(
            'Le mot de passe doit contenir au moins 6 caractères.',
            'يجب أن تتكون كلمة المرور من 6 أحرف على الأقل.',
            'Password must be at least 6 characters.'
          )
        );
        return;
      }
      if (password !== confirmPassword) {
        setError(
          t(
            'Les mots de passe ne correspondent pas.',
            'كلمتا المرور غير متطابقتين.',
            'Passwords do not match.'
          )
        );
        return;
      }
      setSubmitting(true);
      const res = await setupAdmin(cleanEmail, password, confirmPassword);
      setSubmitting(false);
      if (!res.ok) setError(res.error || 'Erreur lors de la configuration.');
      return;
    }

    if (!password) {
      setError(t('Veuillez entrer votre mot de passe.', 'المرجو إدخال كلمة المرور.', 'Please enter your password.'));
      return;
    }
    setSubmitting(true);
    const res = await loginAsAdmin(cleanEmail, password);
    setSubmitting(false);
    if (!res.ok) {
      setError(
        res.error ||
          t(
            'Email ou mot de passe incorrect.',
            'البريد أو كلمة المرور غير صحيحة.',
            'Incorrect email or password.'
          )
      );
    }
  };

  const handleEmployeeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const cleanEmail = employeeEmail.trim();
    const cleanCode = employeeCode.trim();
    if (!cleanEmail) {
      setError(t('Entrez votre Email employé.', 'أدخل بريد الموظف الإلكتروني.', 'Enter your Employee Email.'));
      return;
    }
    if (!cleanCode) {
      setError(
        t(
          'Entrez votre Code employé (ex: EMP-001).',
          'أدخل رمز الموظف (مثال: EMP-001).',
          'Enter your Employee Code (e.g. EMP-001).'
        )
      );
      return;
    }
    setSubmitting(true);
    const res = await loginAsEmployee(cleanEmail, cleanCode);
    setSubmitting(false);
    if (!res.ok) {
      setError(
        res.error ||
          t(
            'Email ou Code employé invalide.',
            'البريد أو رمز الموظف غير صالح.',
            'Invalid employee email or code.'
          )
      );
    }
  };

  const switchMode = (next: LoginMode) => {
    setMode(next);
    setError('');
  };

  return (
    <div dir="ltr" className="min-h-[100dvh] w-full flex flex-col lg:flex-row bg-[#FFFFFF] overflow-x-hidden">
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

          {/* 2 Modes Switcher: ADMIN / EMPLOYÉ */}
          <div className="grid grid-cols-2 gap-2 p-1.5 rounded-2xl bg-[#F2F6FC] border border-[#D6E2F0] mb-6">
            <button
              type="button"
              onClick={() => switchMode('admin')}
              className={`py-3 px-3 rounded-xl text-sm font-bold inline-flex items-center justify-center gap-2 transition-all cursor-pointer ${
                mode === 'admin'
                  ? 'bg-[#1A3A7A] text-white shadow-[0_6px_16px_rgba(26,58,122,0.22)]'
                  : 'text-[#5A6B7A] hover:text-[#1A3A7A]'
              }`}
            >
              <ShieldCheck className="w-4 h-4 shrink-0" />
              <span>ADMIN</span>
            </button>

            <button
              type="button"
              onClick={() => switchMode('employee')}
              className={`py-3 px-3 rounded-xl text-sm font-bold inline-flex items-center justify-center gap-2 transition-all cursor-pointer ${
                mode === 'employee'
                  ? 'bg-[#FF7A00] text-white shadow-[0_6px_16px_rgba(255,122,0,0.28)]'
                  : 'text-[#5A6B7A] hover:text-[#1A3A7A]'
              }`}
            >
              <Users className="w-4 h-4 shrink-0" />
              <span>{t('EMPLOYÉ', 'موظف', 'EMPLOYEE')}</span>
            </button>
          </div>

          {mode === 'admin' ? (
            <form onSubmit={handleAdminSubmit} className="space-y-4">
              {authStatusLoaded && adminSetupRequired && (
                <div className="p-3.5 rounded-xl bg-[#FFF4E8] border border-[#FF7A00]/40 text-xs text-[#0F2A4A] leading-relaxed">
                  <strong className="text-[#FF7A00] block mb-0.5">
                    {t('Configuration initiale Admin', 'الإعداد الأولي لحساب الإدارة', 'Initial Admin Setup')}
                  </strong>
                  {t(
                    'Créez votre mot de passe Admin pour sécuriser le compte belhajsudd@gmail.com.',
                    'أنشئ كلمة مرور الإدارة لحماية الحساب belhajsudd@gmail.com.',
                    'Create your Admin password to secure belhajsudd@gmail.com.'
                  )}
                </div>
              )}

              <div>
                <label
                  htmlFor="mx-admin-email"
                  className="flex items-center gap-2 text-xs font-semibold text-[#1A3A7A] uppercase mb-2"
                >
                  <Mail className="w-4 h-4 text-[#FF7A00]" />
                  {t('Email Admin', 'بريد الإدارة', 'Admin Email')}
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
                  placeholder={adminEmail}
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
                  {adminSetupRequired
                    ? t('Choisir votre Code Admin', 'اختر رمز المدير', 'Choose your Admin Code')
                    : t('Code Admin / Mot de passe', 'رمز المدير / كلمة المرور', 'Admin Code / Password')}
                </label>
                <div className="bg-[#FFFFFF] border-2 border-[#D6E2F0] focus-within:border-[#1A3A7A] rounded-xl flex items-center px-4 py-3.5 focus-within:ring-4 focus-within:ring-[#1A3A7A]/10 transition-all">
                  <input
                    id="mx-admin-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete={adminSetupRequired ? 'new-password' : 'current-password'}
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
                    aria-label={showPassword ? t('Masquer', 'إخفاء', 'Hide') : t('Afficher', 'إظهار', 'Show')}
                    className="text-[#64748B] hover:text-[#1A3A7A] p-1 shrink-0 cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {adminSetupRequired && (
                <div>
                  <label
                    htmlFor="mx-admin-confirm"
                    className="flex items-center gap-2 text-xs font-semibold text-[#1A3A7A] uppercase mb-2"
                  >
                    <Lock className="w-4 h-4 text-[#FF7A00]" />
                    {t('Confirmer le mot de passe', 'تأكيد كلمة المرور', 'Confirm password')}
                  </label>
                  <input
                    id="mx-admin-confirm"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => {
                      setError('');
                      setConfirmPassword(e.target.value);
                    }}
                    placeholder="••••••••"
                    dir="ltr"
                    className="w-full bg-[#FFFFFF] border-2 border-[#D6E2F0] focus:border-[#1A3A7A] rounded-xl px-4 py-3.5 text-sm font-medium text-[#0F2A4A] outline-none focus:ring-4 focus:ring-[#1A3A7A]/10 transition-all"
                  />
                </div>
              )}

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
                    : adminSetupRequired
                      ? t('Créer mon accès Admin', 'إنشاء حساب الإدارة', 'Set up Admin access')
                      : t('Connexion Admin', 'دخول الإدارة', 'Admin Sign In')}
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

              <p className="text-xs text-center text-[#64748B]">
                {t(
                  'Seul l’Admin gère les codes depuis Paramètres → Rôles & Permissions.',
                  'الإدارة فقط تتحكم في الرموز من الإعدادات ← الأدوار والصلاحيات.',
                  'Only the Admin manages codes from Settings → Roles & Permissions.'
                )}
              </p>
            </form>
          ) : (
            <form onSubmit={handleEmployeeSubmit} className="space-y-4">
              <div>
                <label
                  htmlFor="mx-employee-email"
                  className="flex items-center gap-2 text-xs font-semibold text-[#1A3A7A] uppercase mb-2"
                >
                  <Mail className="w-4 h-4 text-[#FF7A00]" />
                  {t('EMAIL EMPLOYÉ', 'بريد الموظف', 'EMPLOYEE EMAIL')}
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
                  placeholder="exemple@gmail.com"
                  dir="ltr"
                  className="w-full bg-[#FFFFFF] border-2 border-[#D6E2F0] focus:border-[#FF7A00] rounded-xl px-4 py-3.5 text-sm font-medium text-[#0F2A4A] placeholder:text-[#94A3B8] outline-none focus:ring-4 focus:ring-[#FF7A00]/15 transition-all"
                />
              </div>

              <div>
                <label
                  htmlFor="mx-employee-code"
                  className="flex items-center gap-2 text-xs font-semibold text-[#1A3A7A] uppercase mb-2"
                >
                  <KeyRound className="w-4 h-4 text-[#FF7A00]" />
                  {t('CODE EMPLOYÉ', 'رمز الموظف', 'EMPLOYEE CODE')}
                </label>
                <input
                  id="mx-employee-code"
                  type="text"
                  autoComplete="off"
                  value={employeeCode}
                  onChange={(e) => {
                    setError('');
                    setEmployeeCode(e.target.value);
                  }}
                  placeholder="EMP-001"
                  dir="ltr"
                  className="w-full bg-[#FFFFFF] border-2 border-[#1A3A7A] focus:border-[#FF7A00] rounded-xl px-4 py-3.5 text-sm font-bold text-[#0F2A4A] placeholder:text-[#94A3B8] placeholder:font-medium outline-none focus:ring-4 focus:ring-[#FF7A00]/15 transition-all"
                />
              </div>

              {error && (
                <p className="text-xs text-[#C2410C] font-semibold bg-[#FFF4E8] border border-[#FF7A00]/35 rounded-xl py-2.5 px-3.5">
                  {error}
                </p>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full cursor-pointer disabled:opacity-60 bg-[#FF7A00] hover:bg-[#E86E00] text-white text-base font-bold py-4 rounded-xl flex items-center justify-center gap-2.5 shadow-[0_10px_24px_rgba(255,122,0,0.28)] active:scale-[0.99] transition-all"
              >
                <span>
                  {submitting
                    ? t('Vérification...', 'جاري التحقق...', 'Checking...')
                    : t('Entrer (Employé)', 'دخول (موظف)', 'Sign In (Employee)')}
                </span>
                {isArabic ? <ArrowLeft className="w-5 h-5" /> : <ArrowRight className="w-5 h-5" />}
              </button>

              <div className="p-3.5 rounded-xl bg-[#F2F6FC] border border-[#D6E2F0] text-xs text-[#5A6B7A] leading-relaxed text-center">
                {t(
                  'Entrez votre Email ET votre Code employé (ex: EMP-001). Code oublié ? Demandez un nouveau code à l’Admin.',
                  'أدخل بريدك الإلكتروني ورمز الموظف معًا (مثال: EMP-001). إذا نسيت الرمز، اطلب رمزًا جديدًا من الإدارة.',
                  'Enter both your Email and Employee Code (e.g. EMP-001). Forgot your code? Ask the Admin for a new one.'
                )}
              </div>
            </form>
          )}
        </div>
      </section>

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
                  {forgotStep === 1 && 'Étape 1 / 3 — Email ou Téléphone'}
                  {forgotStep === 2 && 'Étape 2 / 3 — Code de confirmation'}
                  {forgotStep === 3 && 'Étape 3 / 3 — Nouveau mot de passe'}
                  {forgotStep === 'done' && 'Terminé'}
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

            {forgotStep !== 'done' && (
              <div className="grid grid-cols-3 gap-2">
                {[
                  { n: 1, label: '1. Envoi' },
                  { n: 2, label: '2. Code' },
                  { n: 3, label: '3. Nouveau' },
                ].map((s) => (
                  <div
                    key={s.n}
                    className={`rounded-lg py-1.5 text-center text-[11px] font-bold border ${
                      forgotStep === s.n
                        ? 'bg-[#1A3A7A] border-[#1A3A7A] text-white'
                        : typeof forgotStep === 'number' && forgotStep > s.n
                          ? 'bg-[#EEF2F7] border-[#1A3A7A]/30 text-[#1A3A7A]'
                          : 'bg-[#F8FAFC] border-[#E2EAF4] text-[#94A3B8]'
                    }`}
                  >
                    {s.label}
                  </div>
                ))}
              </div>
            )}

            {forgotStep === 1 && (
              <form onSubmit={handleForgotSend} className="space-y-4">
                <div>
                  <label
                    htmlFor="mx-admin-forgot-target"
                    className="block text-xs font-semibold text-[#1A3A7A] uppercase mb-2"
                  >
                    Email ou Téléphone
                  </label>
                  <input
                    id="mx-admin-forgot-target"
                    type="text"
                    value={forgotTarget}
                    onChange={(e) => {
                      setForgotError('');
                      setForgotTarget(e.target.value);
                    }}
                    placeholder="belhajsudd@gmail.com / 05 28 26 79 86"
                    dir="ltr"
                    className="w-full bg-white border-2 border-[#D6E2F0] focus:border-[#1A3A7A] rounded-xl px-4 py-3 text-sm font-medium text-[#0F2A4A] outline-none focus:ring-4 focus:ring-[#1A3A7A]/10 transition-all"
                  />
                </div>
                {forgotError && (
                  <p className="text-xs text-[#C2410C] font-semibold bg-[#FFF4E8] border border-[#FF7A00]/35 rounded-xl py-2 px-3">
                    {forgotError}
                  </p>
                )}
                <button
                  type="submit"
                  className="w-full bg-[#1A3A7A] hover:bg-[#0F2A4A] text-white text-sm font-bold py-3.5 rounded-xl cursor-pointer transition-colors"
                >
                  Envoyer
                </button>
              </form>
            )}

            {forgotStep === 2 && (
              <form onSubmit={handleForgotVerify} className="space-y-4">
                <div className="p-3.5 rounded-xl bg-[#F2F6FC] border border-[#D6E2F0] space-y-2.5">
                  <p className="text-xs font-bold text-[#1A3A7A]">
                    Code envoyé
                  </p>
                  <div className="p-3 rounded-xl bg-[#FFF4E8] border-2 border-[#FF7A00]/45 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-[#9A3412]">
                        Code de test :{' '}
                        <span
                          dir="ltr"
                          className="text-base font-extrabold tracking-[0.2em] text-[#0F2A4A] select-all"
                        >
                          {forgotGeneratedCode}
                        </span>{' '}
                        - Copie-le pour tester
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={handleCopyTestCode}
                      className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-[#FF7A00]/40 text-xs font-semibold text-[#0F2A4A] hover:bg-[#FFF8F1] cursor-pointer transition-colors"
                    >
                      {forgotCodeCopied ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-[#16A34A]" />
                          <span>Copié</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5 text-[#FF7A00]" />
                          <span>Copier</span>
                        </>
                      )}
                    </button>
                  </div>
                  <p className="text-[11px] text-[#64748B] leading-snug">
                    Mode démo local (aucun SMS/Email envoyé, mot de passe serveur non modifié).
                  </p>
                </div>
                <div>
                  <label
                    htmlFor="mx-admin-forgot-code"
                    className="block text-xs font-semibold text-[#1A3A7A] uppercase mb-2"
                  >
                    Code de confirmation reçu
                  </label>
                  <input
                    id="mx-admin-forgot-code"
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    value={forgotCode}
                    onChange={(e) => {
                      setForgotError('');
                      setForgotCode(e.target.value.replace(/\D/g, '').slice(0, 6));
                    }}
                    placeholder="000000"
                    dir="ltr"
                    className="w-full bg-white border-2 border-[#D6E2F0] focus:border-[#1A3A7A] rounded-xl px-4 py-3 text-center text-lg font-bold tracking-[0.25em] text-[#0F2A4A] outline-none focus:ring-4 focus:ring-[#1A3A7A]/10 transition-all"
                  />
                </div>
                {forgotError && (
                  <p className="text-xs text-[#C2410C] font-semibold bg-[#FFF4E8] border border-[#FF7A00]/35 rounded-xl py-2 px-3">
                    {forgotError}
                  </p>
                )}
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setForgotError('');
                      setForgotStep(1);
                    }}
                    className="w-1/3 border border-[#D6E2F0] text-[#5A6B7A] hover:bg-[#F2F6FC] text-sm font-semibold py-3 rounded-xl cursor-pointer transition-colors"
                  >
                    Retour
                  </button>
                  <button
                    type="submit"
                    className="flex-1 bg-[#1A3A7A] hover:bg-[#0F2A4A] text-white text-sm font-bold py-3 rounded-xl cursor-pointer transition-colors"
                  >
                    Vérifier
                  </button>
                </div>
              </form>
            )}

            {forgotStep === 3 && (
              <form onSubmit={handleForgotChange} className="space-y-4">
                <div>
                  <label
                    htmlFor="mx-admin-forgot-new"
                    className="block text-xs font-semibold text-[#1A3A7A] uppercase mb-2"
                  >
                    Nouveau mot de passe
                  </label>
                  <input
                    id="mx-admin-forgot-new"
                    type="password"
                    autoComplete="new-password"
                    value={forgotNewPassword}
                    onChange={(e) => {
                      setForgotError('');
                      setForgotNewPassword(e.target.value);
                    }}
                    placeholder="••••••••"
                    dir="ltr"
                    className="w-full bg-white border-2 border-[#D6E2F0] focus:border-[#1A3A7A] rounded-xl px-4 py-3 text-sm font-medium text-[#0F2A4A] outline-none focus:ring-4 focus:ring-[#1A3A7A]/10 transition-all"
                  />
                </div>
                <div>
                  <label
                    htmlFor="mx-admin-forgot-confirm"
                    className="block text-xs font-semibold text-[#1A3A7A] uppercase mb-2"
                  >
                    Confirmer le nouveau mot de passe
                  </label>
                  <input
                    id="mx-admin-forgot-confirm"
                    type="password"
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
                  <p className="text-xs text-[#C2410C] font-semibold bg-[#FFF4E8] border border-[#FF7A00]/35 rounded-xl py-2 px-3">
                    {forgotError}
                  </p>
                )}
                <button
                  type="submit"
                  className="w-full bg-[#1A3A7A] hover:bg-[#0F2A4A] text-white text-sm font-bold py-3.5 rounded-xl cursor-pointer transition-colors"
                >
                  Changer
                </button>
              </form>
            )}

            {forgotStep === 'done' && (
              <div className="space-y-4">
                <div className="p-3.5 rounded-xl bg-[#F2F6FC] border border-[#D6E2F0] text-xs text-[#0F2A4A] leading-relaxed">
                  Le mot de passe serveur n’a pas été modifié car aucune vérification Email/SMS n’est connectée. Pour changer le vrai mot de passe Admin en toute sécurité, connectez-vous puis allez dans <strong>Paramètres → Rôles &amp; Permissions</strong> (ou modifiez <code>ADMIN_PASSWORD</code> dans les Secrets).
                </div>
                <button
                  type="button"
                  onClick={closeForgotModal}
                  className="w-full bg-[#1A3A7A] hover:bg-[#0F2A4A] text-white text-sm font-bold py-3.5 rounded-xl cursor-pointer transition-colors"
                >
                  Fermer
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
