import React, { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Mail,
  ShieldCheck,
  Truck,
  Users,
  Wrench,
  Lock,
} from 'lucide-react';
import { useApp } from '../store';
import { isRtlLanguage } from '../i18n';
import { LanguageSwitcher } from './LanguageSwitcher';
import { MotorxiaLogo } from './Brand';

type LoginMode = 'admin' | 'employee';
type ResetStep = 1 | 2 | 3 | 'done';

export const LoginScreen: React.FC = () => {
  const {
    adminEmail,
    adminSetupRequired,
    envPasswordConfigured,
    authStatusLoaded,
    setupAdmin,
    loginAsAdmin,
    loginAsEmployee,
    requestPasswordReset,
    verifyPasswordResetCode,
    confirmPasswordReset,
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

  // Forgot password / code 3-step recovery state
  const [resetOpen, setResetOpen] = useState(false);
  const [resetStep, setResetStep] = useState<ResetStep>(1);
  const [resetIdentifier, setResetIdentifier] = useState('');
  const [resetId, setResetId] = useState('');
  const [resetAccountType, setResetAccountType] = useState<'admin' | 'employee' | null>(null);
  const [resetAccountLabel, setResetAccountLabel] = useState('');
  const [resetInfoMessage, setResetInfoMessage] = useState('');
  const [resetDemoCode, setResetDemoCode] = useState<string | null>(null);
  const [resetOtpInput, setResetOtpInput] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [newResetCode, setNewResetCode] = useState('');
  const [confirmResetCode, setConfirmResetCode] = useState('');
  const [showNewResetCode, setShowNewResetCode] = useState(false);
  const [resetSuccessMessage, setResetSuccessMessage] = useState('');
  const [resetUpdatedCode, setResetUpdatedCode] = useState<string | null>(null);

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
        setError(t('Le mot de passe doit contenir au moins 6 caractères.', 'يجب أن تتكون كلمة المرور من 6 أحرف على الأقل.', 'Password must be at least 6 characters.'));
        return;
      }
      if (password !== confirmPassword) {
        setError(t('Les mots de passe ne correspondent pas.', 'كلمتا المرور غير متطابقتين.', 'Passwords do not match.'));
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
      setError(res.error || t('Email ou mot de passe incorrect.', 'البريد أو كلمة المرور غير صحيحة.', 'Incorrect email or password.'));
    }
  };

  const handleEmployeeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const cleanEmail = employeeEmail.trim();
    const cleanCode = employeeCode.trim();
    if (!cleanEmail) {
      setError(
        t(
          'Entrez votre Email employé.',
          'أدخل بريد الموظف الإلكتروني.',
          'Enter your Employee Email.'
        )
      );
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

  const openResetFlow = () => {
    setError('');
    setResetOpen(true);
    setResetStep(1);
    setResetIdentifier(mode === 'admin' ? email.trim() : employeeEmail.trim());
    setResetId('');
    setResetAccountType(null);
    setResetAccountLabel('');
    setResetInfoMessage('');
    setResetDemoCode(null);
    setResetOtpInput('');
    setResetToken('');
    setNewResetCode('');
    setConfirmResetCode('');
    setShowNewResetCode(false);
    setResetSuccessMessage('');
    setResetUpdatedCode(null);
  };

  const closeResetFlow = (returnToMode?: LoginMode) => {
    setResetOpen(false);
    setError('');
    if (returnToMode) {
      setMode(returnToMode);
      if (returnToMode === 'admin') {
        setPassword('');
      } else if (resetUpdatedCode) {
        setEmployeeCode(resetUpdatedCode);
      } else {
        setEmployeeCode('');
      }
    }
  };

  const handleResetRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const clean = resetIdentifier.trim();
    if (!clean) {
      setError(
        t(
          'Entrez votre Email ou votre numéro de téléphone.',
          'أدخل بريدك الإلكتروني أو رقم هاتفك.',
          'Enter your Email or phone number.'
        )
      );
      return;
    }
    setSubmitting(true);
    const res = await requestPasswordReset(clean, mode);
    setSubmitting(false);
    if (!res.ok || !res.resetId) {
      setError(
        res.error ||
          t(
            'Aucun compte trouvé avec cet Email ou numéro de téléphone.',
            'لم يتم العثور على أي حساب بهذا البريد أو رقم الهاتف.',
            'No account found with this Email or phone number.'
          )
      );
      return;
    }
    setResetId(res.resetId);
    setResetAccountType(res.accountType || mode);
    setResetAccountLabel(res.accountLabel || '');
    setResetDemoCode(res.demoMode && res.demoCode ? res.demoCode : null);
    setResetInfoMessage(
      res.message || 'Un code de confirmation a été envoyé à ton Email / Téléphone'
    );
    setResetOtpInput('');
    setResetStep(2);
  };

  const handleResetVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const cleanOtp = resetOtpInput.trim();
    if (!/^\d{6}$/.test(cleanOtp)) {
      setError(
        t(
          'Entrez le code de confirmation à 6 chiffres.',
          'أدخل رمز التأكيد المكون من 6 أرقام.',
          'Enter the 6-digit confirmation code.'
        )
      );
      return;
    }
    setSubmitting(true);
    const res = await verifyPasswordResetCode(resetId, cleanOtp);
    setSubmitting(false);
    if (!res.ok || !res.resetToken) {
      setError(res.error || t('Code de confirmation incorrect.', 'رمز التأكيد غير صحيح.', 'Incorrect confirmation code.'));
      return;
    }
    setResetToken(res.resetToken);
    if (res.accountType) setResetAccountType(res.accountType);
    setNewResetCode('');
    setConfirmResetCode('');
    setResetStep(3);
  };

  const handleResetConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!newResetCode || !confirmResetCode) {
      setError(
        t(
          'Veuillez remplir les deux champs du nouveau code.',
          'المرجو ملء خانتي الرمز الجديد.',
          'Please fill both new code fields.'
        )
      );
      return;
    }
    if (newResetCode !== confirmResetCode) {
      setError('Les codes ne correspondent pas');
      return;
    }
    if (resetAccountType === 'admin' && newResetCode.length < 6) {
      setError(
        t(
          'Le nouveau mot de passe Admin doit contenir au moins 6 caractères.',
          'يجب أن تتكون كلمة مرور الإدارة الجديدة من 6 أحرف على الأقل.',
          'New Admin password must be at least 6 characters.'
        )
      );
      return;
    }
    if (resetAccountType === 'employee' && newResetCode.trim().length < 2) {
      setError(
        t(
          'Le nouveau code doit contenir au moins 2 caractères.',
          'يجب أن يتكون الرمز الجديد من حرفين على الأقل.',
          'New code must be at least 2 characters.'
        )
      );
      return;
    }
    setSubmitting(true);
    const res = await confirmPasswordReset(resetToken, newResetCode, confirmResetCode);
    setSubmitting(false);
    if (!res.ok) {
      setError(res.error || t('Impossible de changer le code.', 'تعذر تغيير الرمز.', 'Could not change the code.'));
      return;
    }
    setResetUpdatedCode(res.updatedCode || null);
    setResetSuccessMessage(
      res.message || 'Ton code a été changé avec succès, connecte-toi avec le nouveau code'
    );
    setResetStep('done');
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
              {t('La puissance au service de votre route', 'القوة في خدمة طريقك', 'Power at the service of your road')}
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
          © {new Date().getFullYear()} STE BELHAJ SUD — {t('Distribution officielle lubrifiants', 'التوزيع الرسمي للزيوت ومواد التشحيم', 'Official lubricants distribution')}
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
          {resetOpen ? (
            <div className="space-y-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="text-[20px] font-bold text-[#0F2A4A] leading-[1.4] text-start">
                    {t('Mot de passe / Code oublié ?', 'نسيت كلمة المرور / الرمز؟', 'Forgot Password / Code?')}
                  </h2>
                  <p className="text-sm text-[#64748B] mt-1 text-start">
                    {resetStep === 1 &&
                      t(
                        'Étape 1/3 — Demander le code de confirmation',
                        'الخطوة 1/3 — طلب رمز التأكيد',
                        'Step 1/3 — Request confirmation code'
                      )}
                    {resetStep === 2 &&
                      t(
                        'Étape 2/3 — Vérifier le code reçu',
                        'الخطوة 2/3 — التحقق من الرمز المستلم',
                        'Step 2/3 — Verify received code'
                      )}
                    {resetStep === 3 &&
                      t(
                        'Étape 3/3 — Choisir un nouveau code',
                        'الخطوة 3/3 — اختيار رمز جديد',
                        'Step 3/3 — Choose a new code'
                      )}
                    {resetStep === 'done' &&
                      t('Réinitialisation terminée', 'تمت إعادة التعيين بنجاح', 'Reset complete')}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => closeResetFlow()}
                  className="text-xs font-semibold text-[#1A3A7A] hover:text-[#FF7A00] inline-flex items-center gap-1 shrink-0 py-1.5 px-2.5 rounded-lg bg-[#F2F6FC] cursor-pointer transition-colors"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>{t('Retour', 'رجوع', 'Back')}</span>
                </button>
              </div>

              {/* 3-step indicator */}
              {resetStep !== 'done' && (
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { n: 1, label: t('Demande', 'الطلب', 'Request') },
                    { n: 2, label: t('Confirmation', 'التأكيد', 'Confirm') },
                    { n: 3, label: t('Nouveau Code', 'رمز جديد', 'New Code') },
                  ].map((s) => {
                    const active = resetStep === s.n;
                    const done = typeof resetStep === 'number' && resetStep > s.n;
                    return (
                      <div
                        key={s.n}
                        className={`rounded-xl border px-2.5 py-2 text-center text-[11px] font-bold transition-all ${
                          active
                            ? 'bg-[#1A3A7A] border-[#1A3A7A] text-white'
                            : done
                              ? 'bg-[#FFF4E8] border-[#FF7A00]/40 text-[#C2410C]'
                              : 'bg-[#F2F6FC] border-[#D6E2F0] text-[#64748B]'
                        }`}
                      >
                        {s.n}. {s.label}
                      </div>
                    );
                  })}
                </div>
              )}

              {resetStep === 1 && (
                <form onSubmit={handleResetRequest} className="space-y-4">
                  <div>
                    <label
                      htmlFor="mx-reset-identifier"
                      className="flex items-center gap-2 text-xs font-semibold text-[#1A3A7A] uppercase mb-2"
                    >
                      <Mail className="w-4 h-4 text-[#FF7A00]" />
                      {t('Email ou Numéro téléphone', 'البريد الإلكتروني أو رقم الهاتف', 'Email or Phone number')}
                    </label>
                    <input
                      id="mx-reset-identifier"
                      type="text"
                      value={resetIdentifier}
                      onChange={(e) => {
                        setError('');
                        setResetIdentifier(e.target.value);
                      }}
                      placeholder="ahmed.test@gmail.com / 05 28 26 79 86"
                      dir="ltr"
                      className="w-full bg-[#FFFFFF] border-2 border-[#D6E2F0] focus:border-[#1A3A7A] rounded-xl px-4 py-3.5 text-sm font-medium text-[#0F2A4A] outline-none focus:ring-4 focus:ring-[#1A3A7A]/10 transition-all"
                    />
                  </div>

                  {envPasswordConfigured && mode === 'admin' && (
                    <div className="p-3 rounded-xl bg-[#F2F6FC] border border-[#D6E2F0] text-xs text-[#5A6B7A] leading-relaxed">
                      {t(
                        'Note : le mot de passe Admin est actuellement défini dans les Secrets serveur (ADMIN_PASSWORD). Pour le modifier, mettez-le à jour dans Paramètres → Secrets. La réinitialisation 3 étapes fonctionne immédiatement pour les comptes Employé.',
                        'ملاحظة: كلمة مرور الإدارة محددة حاليًا في إعدادات السيرفر (ADMIN_PASSWORD). لتغييرها عدّلها في الإعدادات. إعادة التعيين من 3 خطوات تعمل فورًا للموظفين.',
                        'Note: the Admin password is set via server secret (ADMIN_PASSWORD). Update it in Settings → Secrets. The 3-step reset works immediately for Employees.'
                      )}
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
                    className="w-full cursor-pointer disabled:opacity-60 bg-[#1A3A7A] hover:bg-[#0F2A4A] text-white text-sm sm:text-base font-bold py-4 rounded-xl flex items-center justify-center gap-2.5 shadow-[0_10px_24px_rgba(26,58,122,0.22)] active:scale-[0.99] transition-all"
                  >
                    <span>
                      {submitting
                        ? t('Envoi en cours...', 'جاري الإرسال...', 'Sending...')
                        : t('Envoyer le code de confirmation', 'إرسال رمز التأكيد', 'Send confirmation code')}
                    </span>
                    {isArabic ? <ArrowLeft className="w-5 h-5" /> : <ArrowRight className="w-5 h-5" />}
                  </button>

                  <p className="text-xs text-center text-[#64748B]">
                    {t(
                      'Fonctionne pour Admin et Employé. Mode DÉMO actif pour tester la réception du code à l’écran.',
                      'يعمل للمدير والموظف. وضع التجربة مفعّل لعرض الرمز على الشاشة للاختبار.',
                      'Works for both Admin and Employee. DEMO mode displays the code on screen for testing.'
                    )}
                  </p>
                </form>
              )}

              {resetStep === 2 && (
                <form onSubmit={handleResetVerify} className="space-y-4">
                  <div className="p-3.5 rounded-xl bg-[#F2F6FC] border border-[#D6E2F0] text-xs text-[#0F2A4A] leading-relaxed">
                    <strong className="text-[#1A3A7A] block mb-0.5">{resetInfoMessage}</strong>
                    {resetAccountLabel && (
                      <span className="text-[#5A6B7A]">
                        {t('Compte détecté :', 'الحساب:', 'Account:')}{' '}
                        <span className="font-semibold text-[#0F2A4A]">
                          {resetAccountLabel} ({resetAccountType === 'admin' ? 'ADMIN' : t('EMPLOYÉ', 'موظف', 'EMPLOYEE')})
                        </span>
                      </span>
                    )}
                  </div>

                  {resetDemoCode && (
                    <div className="p-4 rounded-xl bg-[#FFF4E8] border-2 border-[#FF7A00]/50 text-center space-y-1">
                      <span className="text-[11px] font-bold uppercase tracking-wide text-[#C2410C] block">
                        {t('Mode DÉMO — Code de confirmation (Email / SMS bientôt)', 'وضع التجربة — رمز التأكيد (البريد/SMS قريبًا)', 'DEMO Mode — Confirmation code')}
                      </span>
                      <div
                        dir="ltr"
                        className="text-3xl font-extrabold tracking-[0.25em] text-[#0F2A4A] select-all"
                      >
                        {resetDemoCode}
                      </div>
                    </div>
                  )}

                  <div>
                    <label
                      htmlFor="mx-reset-otp"
                      className="flex items-center gap-2 text-xs font-semibold text-[#1A3A7A] uppercase mb-2"
                    >
                      <KeyRound className="w-4 h-4 text-[#FF7A00]" />
                      {t('Code de confirmation reçu', 'رمز التأكيد المستلم', 'Received confirmation code')}
                    </label>
                    <input
                      id="mx-reset-otp"
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      value={resetOtpInput}
                      onChange={(e) => {
                        setError('');
                        setResetOtpInput(e.target.value.replace(/\D/g, '').slice(0, 6));
                      }}
                      placeholder="123456"
                      dir="ltr"
                      className="w-full bg-[#FFFFFF] border-2 border-[#1A3A7A] focus:border-[#FF7A00] rounded-xl px-4 py-3.5 text-center text-xl font-bold tracking-[0.2em] text-[#0F2A4A] placeholder:text-[#94A3B8] placeholder:font-medium placeholder:tracking-normal outline-none focus:ring-4 focus:ring-[#FF7A00]/15 transition-all"
                    />
                  </div>

                  {error && (
                    <p className="text-xs text-[#C2410C] font-semibold bg-[#FFF4E8] border border-[#FF7A00]/35 rounded-xl py-2.5 px-3.5">
                      {error}
                    </p>
                  )}

                  <div className="flex flex-col sm:flex-row gap-2.5">
                    <button
                      type="button"
                      onClick={() => {
                        setError('');
                        setResetStep(1);
                      }}
                      className="sm:w-1/3 py-3.5 px-4 rounded-xl border border-[#D6E2F0] text-sm font-semibold text-[#5A6B7A] hover:text-[#1A3A7A] hover:bg-[#F2F6FC] cursor-pointer transition-colors"
                    >
                      {t('Renvoyer', 'إعادة الإرسال', 'Resend')}
                    </button>
                    <button
                      type="submit"
                      disabled={submitting}
                      className="flex-1 cursor-pointer disabled:opacity-60 bg-[#FF7A00] hover:bg-[#E86E00] text-white text-base font-bold py-3.5 rounded-xl flex items-center justify-center gap-2 shadow-[0_10px_24px_rgba(255,122,0,0.28)] active:scale-[0.99] transition-all"
                    >
                      <span>{submitting ? t('Vérification...', 'جاري التحقق...', 'Verifying...') : t('Vérifier', 'تحقق', 'Verify')}</span>
                      {isArabic ? <ArrowLeft className="w-5 h-5" /> : <ArrowRight className="w-5 h-5" />}
                    </button>
                  </div>
                </form>
              )}

              {resetStep === 3 && (
                <form onSubmit={handleResetConfirm} className="space-y-4">
                  <div className="p-3 rounded-xl bg-[#F2F6FC] border border-[#D6E2F0] text-xs text-[#5A6B7A]">
                    {resetAccountType === 'admin'
                      ? t(
                          'Choisissez le nouveau mot de passe Admin (6 caractères minimum).',
                          'اختر كلمة مرور الإدارة الجديدة (6 أحرف على الأقل).',
                          'Choose your new Admin password (at least 6 characters).'
                        )
                      : t(
                          'Choisissez votre nouveau Code Employé (ex: EMP-015 ou code personnel).',
                          'اختر رمز الموظف الجديد (مثال: EMP-015).',
                          'Choose your new Employee Code (e.g. EMP-015).'
                        )}
                  </div>

                  <div>
                    <label
                      htmlFor="mx-reset-new-code"
                      className="flex items-center gap-2 text-xs font-semibold text-[#1A3A7A] uppercase mb-2"
                    >
                      <Lock className="w-4 h-4 text-[#FF7A00]" />
                      {t('Nouveau Code', 'الرمز الجديد', 'New Code')}
                    </label>
                    <div className="bg-[#FFFFFF] border-2 border-[#D6E2F0] focus-within:border-[#1A3A7A] rounded-xl flex items-center px-4 py-3.5 focus-within:ring-4 focus-within:ring-[#1A3A7A]/10 transition-all">
                      <input
                        id="mx-reset-new-code"
                        type={showNewResetCode ? 'text' : 'password'}
                        autoComplete="new-password"
                        value={newResetCode}
                        onChange={(e) => {
                          setError('');
                          setNewResetCode(e.target.value);
                        }}
                        placeholder={resetAccountType === 'admin' ? '••••••••' : 'EMP-015'}
                        dir="ltr"
                        className="w-full border-none outline-none bg-transparent text-sm font-semibold text-[#0F2A4A]"
                      />
                      <button
                        type="button"
                        onClick={() => setShowNewResetCode((v) => !v)}
                        aria-label={showNewResetCode ? t('Masquer', 'إخفاء', 'Hide') : t('Afficher', 'إظهار', 'Show')}
                        className="text-[#64748B] hover:text-[#1A3A7A] p-1 shrink-0 cursor-pointer"
                      >
                        {showNewResetCode ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="mx-reset-confirm-code"
                      className="flex items-center gap-2 text-xs font-semibold text-[#1A3A7A] uppercase mb-2"
                    >
                      <Lock className="w-4 h-4 text-[#FF7A00]" />
                      {t('Confirmer le Nouveau Code', 'تأكيد الرمز الجديد', 'Confirm New Code')}
                    </label>
                    <input
                      id="mx-reset-confirm-code"
                      type={showNewResetCode ? 'text' : 'password'}
                      autoComplete="new-password"
                      value={confirmResetCode}
                      onChange={(e) => {
                        setError('');
                        setConfirmResetCode(e.target.value);
                      }}
                      placeholder={resetAccountType === 'admin' ? '••••••••' : 'EMP-015'}
                      dir="ltr"
                      className="w-full bg-[#FFFFFF] border-2 border-[#D6E2F0] focus:border-[#1A3A7A] rounded-xl px-4 py-3.5 text-sm font-semibold text-[#0F2A4A] outline-none focus:ring-4 focus:ring-[#1A3A7A]/10 transition-all"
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
                    className="w-full cursor-pointer disabled:opacity-60 bg-[#1A3A7A] hover:bg-[#0F2A4A] text-white text-base font-bold py-4 rounded-xl flex items-center justify-center gap-2.5 shadow-[0_10px_24px_rgba(26,58,122,0.22)] active:scale-[0.99] transition-all"
                  >
                    <span>
                      {submitting
                        ? t('Mise à jour...', 'جاري التحديث...', 'Updating...')
                        : t('Changer le Code', 'تغيير الرمز', 'Change Code')}
                    </span>
                    {isArabic ? <ArrowLeft className="w-5 h-5" /> : <ArrowRight className="w-5 h-5" />}
                  </button>
                </form>
              )}

              {resetStep === 'done' && (
                <div className="space-y-5 text-center py-2">
                  <div className="w-14 h-14 mx-auto rounded-full bg-[#ECFDF5] border border-[#10B981]/30 flex items-center justify-center text-[#059669]">
                    <CheckCircle2 className="w-8 h-8" />
                  </div>
                  <div className="space-y-2">
                    <p className="text-base font-bold text-[#0F2A4A] leading-relaxed">
                      {resetSuccessMessage}
                    </p>
                    {resetUpdatedCode && (
                      <p className="text-xs text-[#5A6B7A]">
                        {t('Nouveau code employé :', 'رمز الموظف الجديد:', 'New employee code:')}{' '}
                        <span className="font-bold text-[#1A3A7A]" dir="ltr">
                          {resetUpdatedCode}
                        </span>
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => closeResetFlow(resetAccountType || mode)}
                    className="w-full cursor-pointer bg-[#FF7A00] hover:bg-[#E86E00] text-white text-base font-bold py-4 rounded-xl flex items-center justify-center gap-2 shadow-[0_10px_24px_rgba(255,122,0,0.28)] active:scale-[0.99] transition-all"
                  >
                    <span>{t('Se connecter maintenant', 'تسجيل الدخول الآن', 'Sign in now')}</span>
                    {isArabic ? <ArrowLeft className="w-5 h-5" /> : <ArrowRight className="w-5 h-5" />}
                  </button>
                </div>
              )}
            </div>
          ) : (
            <>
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
                        ? t('Choisir un mot de passe', 'اختر كلمة مرور', 'Choose a password')
                        : t('Mot de passe', 'كلمة المرور', 'Password')}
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
                    {!adminSetupRequired && (
                      <div className="mt-2 flex justify-end">
                        <button
                          type="button"
                          onClick={openResetFlow}
                          className="text-xs font-semibold text-[#1A3A7A] hover:text-[#FF7A00] hover:underline cursor-pointer transition-colors"
                        >
                          {t('Mot de passe / Code oublié ?', 'نسيت كلمة المرور / الرمز؟', 'Forgot Password / Code?')}
                        </button>
                      </div>
                    )}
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

                  <p className="text-xs text-center text-[#64748B] pt-1">
                    {t(
                      'Accès complet : stock, ventes, produits, rapports et gestion des codes employés.',
                      'صلاحيات كاملة: المخزون، المبيعات، المنتجات، التقارير ورموز الموظفين.',
                      'Full access: stock, sales, products, reports and employee code management.'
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
                    <div className="mt-2 flex justify-end">
                      <button
                        type="button"
                        onClick={openResetFlow}
                        className="text-xs font-semibold text-[#1A3A7A] hover:text-[#FF7A00] hover:underline cursor-pointer transition-colors"
                      >
                        {t('Mot de passe / Code oublié ?', 'نسيت كلمة المرور / الرمز؟', 'Forgot Password / Code?')}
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
                      'Entrez votre Email ET votre Code employé (ex: EMP-001). Les deux doivent correspondre au même compte.',
                      'أدخل بريدك الإلكتروني ورمز الموظف معًا (مثال: EMP-001). يجب أن يتطابقا مع نفس الحساب.',
                      'Enter both your Email and Employee Code (e.g. EMP-001). Both must match the same account.'
                    )}
                  </div>
                </form>
              )}
            </>
          )}
        </div>
      </section>
    </div>
  );
};
