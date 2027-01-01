import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Mail,
  Pencil,
  Plus,
  RotateCcw,
  Save,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { useApp } from '../store';
import { deleteEmployeeRoleFromFirestore } from '../utils/firestoreRoles';
import { EmployeeAccess, UserAccount } from '../types';
import { ModalCloseButton, ModalPortal } from './ModalPortal';
import {
  EMPTY_PERM,
  FULL_PERM,
  ModulePerm,
  PermAction,
  ROLE_MODULES,
  StoredRolesState,
  UnifiedRoleDef,
  buildEmptyModuleMap,
  findPrimaryUserForRole,
  getPermissionsForRole,
  resolveRoleIdForUser,
  saveRolesStore,
} from '../utils/rolesStore';

export const RolesPermissionsSection: React.FC = () => {
  const {
    state,
    setState,
    rolesStore,
    ownerAccess,
    updateOwnerAccess,
    employeeCodes,
    createEmployeeAccess,
    updateEmployeeAccess,
    deleteEmployeeAccess,
    addSecurityLog,
    showToast,
    language,
    t,
  } = useApp();

  const [selectedRoleId, setSelectedRoleId] = useState<string>(() =>
    rolesStore.roles.some((r) => r.id === 'owner') ? 'owner' : rolesStore.roles[0]?.id || 'owner'
  );

  // Role Create / Edit modal state (unified with Login & Employees!)
  const [roleModalOpen, setRoleModalOpen] = useState(false);
  const [editingRole, setEditingRole] = useState<UnifiedRoleDef | null>(null);
  const [editingEmployeeId, setEditingEmployeeId] = useState<string | null>(null);
  const [roleNameDraft, setRoleNameDraft] = useState('');
  const [roleEmployeeNameDraft, setRoleEmployeeNameDraft] = useState('');
  const [roleEmailDraft, setRoleEmailDraft] = useState('');
  const [rolePinDraft, setRolePinDraft] = useState('');
  const [roleNewPinDraft, setRoleNewPinDraft] = useState('');
  const [roleConfirmPinDraft, setRoleConfirmPinDraft] = useState('');
  const [roleDescDraft, setRoleDescDraft] = useState('');
  const [roleError, setRoleError] = useState('');
  const [roleSaving, setRoleSaving] = useState(false);

  // Direct Admin code form state
  const [quickAdminCode, setQuickAdminCode] = useState('');
  const [showQuickAdminCode, setShowQuickAdminCode] = useState(false);
  const [quickAdminSaving, setQuickAdminSaving] = useState(false);
  const [quickAdminError, setQuickAdminError] = useState('');
  const [quickAdminSuccess, setQuickAdminSuccess] = useState('');

  // Assign user modal state
  const [assignModalOpen, setAssignModalOpen] = useState(false);

  const selectedRole = useMemo(
    () => rolesStore.roles.find((r) => r.id === selectedRoleId) || rolesStore.roles[0],
    [rolesStore.roles, selectedRoleId]
  );

  const selectedPerms = useMemo(
    () => getPermissionsForRole(selectedRole.id, rolesStore),
    [rolesStore, selectedRole.id]
  );

  const [draftPerms, setDraftPerms] = useState<Record<string, ModulePerm>>(selectedPerms);

  useEffect(() => {
    setDraftPerms(selectedPerms);
  }, [selectedRole.id, selectedPerms]);

  const isArabic = language === 'ar' || language === 'darija';

  const displayRoleName = (r: UnifiedRoleDef) => (isArabic && r.arName ? r.arName : r.name);

  const findEmployeeForRole = (role: UnifiedRoleDef): EmployeeAccess | undefined => {
    if (role.isOwner) return undefined;
    return (
      employeeCodes.find((e) => e.id === `ec-role-${role.id}`) ||
      (role.isSystem && role.mappedUserRole
        ? employeeCodes.find((e) => e.role === role.mappedUserRole)
        : undefined)
    );
  };

  const getLiveCodeForRole = (role: UnifiedRoleDef): string => {
    if (role.isOwner) return ownerAccess?.pin || role.pin;
    const emp = findEmployeeForRole(role);
    return emp?.code || role.pin;
  };

  const getLastAccess = (u: UserAccount): string => {
    if (u.lastLogin) return u.lastLogin;
    const match = state.securityLogs.find(
      (l) =>
        l.user &&
        u.name &&
        l.user.trim().toLowerCase().includes(u.name.trim().toLowerCase())
    );
    return match?.timestamp || '—';
  };

  const getEmployeesForRole = (role: UnifiedRoleDef): Array<{
    id: string;
    name: string;
    code: string;
    email?: string;
    phone?: string;
    isOwner?: boolean;
    lastLogin: string;
  }> => {
    if (role.isOwner) {
      return [
        {
          id: 'owner-access',
          name: ownerAccess?.name || 'Admin STE BELHAJ SUD',
          code: ownerAccess?.pin || role.pin,
          email: ownerAccess?.email || 'belhajsudd@gmail.com',
          phone: ownerAccess?.phone || '05 28 26 79 86',
          isOwner: true,
          lastLogin: getLastAccess({ name: ownerAccess?.name || 'Admin STE BELHAJ SUD' } as UserAccount),
        },
      ];
    }
    const targetRole = role.mappedUserRole || 'worker';
    const members = role.isSystem
      ? employeeCodes.filter((e) => e.id === `ec-role-${role.id}` || e.role === targetRole)
      : employeeCodes.filter((e) => e.id === `ec-role-${role.id}`);
    return members.map((e) => ({
      id: e.id,
      name: e.name,
      code: e.code,
      email: e.email,
      phone: e.phone,
      lastLogin: getLastAccess({ name: e.name } as UserAccount),
    }));
  };

  const selectedRoleMembers = useMemo(
    () => getEmployeesForRole(selectedRole),
    [selectedRole, ownerAccess, employeeCodes, state.securityLogs]
  );

  const togglePerm = (moduleId: string, action: PermAction) => {
    if (selectedRole.isOwner && moduleId === 'settings') {
      showToast(
        t(
          'Impossible de décocher Paramètres pour Propriétaire',
          'لا يمكن إلغاء الإعدادات لدور المالك',
          'Cannot uncheck Settings for Owner'
        ),
        'error'
      );
      return;
    }

    setDraftPerms((prev) => {
      const current = prev[moduleId] ? { ...prev[moduleId] } : { ...EMPTY_PERM };
      const nextVal = !current[action];

      if (action === 'view' && !nextVal) {
        return {
          ...prev,
          [moduleId]: { ...EMPTY_PERM },
        };
      }

      const updated: ModulePerm = { ...current, [action]: nextVal };
      if (action !== 'view' && nextVal) {
        updated.view = true;
      }

      return {
        ...prev,
        [moduleId]: updated,
      };
    });
  };

  const checkAll = () => {
    const next: Record<string, ModulePerm> = {};
    for (const m of ROLE_MODULES) {
      next[m.id] = { ...FULL_PERM };
    }
    setDraftPerms(next);
  };

  const uncheckAll = () => {
    const next: Record<string, ModulePerm> = {};
    for (const m of ROLE_MODULES) {
      if (selectedRole.isOwner && m.id === 'settings') {
        next[m.id] = { ...FULL_PERM };
      } else {
        next[m.id] = { ...EMPTY_PERM };
      }
    }
    setDraftPerms(next);
  };

  const savePermissions = () => {
    const finalMap: Record<string, ModulePerm> = {};
    for (const m of ROLE_MODULES) {
      finalMap[m.id] =
        selectedRole.isOwner && m.id === 'settings'
          ? { ...FULL_PERM }
          : { ...(draftPerms[m.id] || EMPTY_PERM) };
    }
    const next: StoredRolesState = {
      ...rolesStore,
      permissions: {
        ...rolesStore.permissions,
        [selectedRole.id]: finalMap,
      },
    };
    saveRolesStore(next);
    addSecurityLog('Rôles & Permissions', `Permissions enregistrées pour le rôle ${selectedRole.name}`);
    showToast(
      t(
        `Permissions enregistrées pour ${selectedRole.name} (actif immédiatement)`,
        `تم حفظ صلاحيات الدور ${displayRoleName(selectedRole)} (مفعّل فورًا)`,
        `Permissions saved for ${selectedRole.name}`
      ),
      'success'
    );
  };

  const openCreateRole = () => {
    setEditingRole(null);
    setEditingEmployeeId(null);
    setRoleNameDraft('');
    setRoleEmployeeNameDraft('');
    setRoleEmailDraft('');
    setRolePinDraft('');
    setRoleNewPinDraft('');
    setRoleConfirmPinDraft('');
    setRoleDescDraft('');
    setRoleError('');
    setRoleModalOpen(true);
  };

  const openEditRole = (role: UnifiedRoleDef, specificEmployee?: EmployeeAccess) => {
    const emp = specificEmployee || findEmployeeForRole(role);
    setEditingRole(role);
    setEditingEmployeeId(role.isOwner ? null : emp?.id || null);
    setRoleNameDraft(role.isOwner ? ownerAccess?.roleLabel || role.name : role.name);
    setRoleEmployeeNameDraft(
      role.isOwner
        ? ownerAccess?.name || 'Admin STE BELHAJ SUD'
        : emp?.name || role.name
    );
    setRoleEmailDraft(
      role.isOwner
        ? ownerAccess?.email || role.email || 'belhajsudd@gmail.com'
        : emp?.email || role.email || ''
    );
    setRolePinDraft(
      role.isOwner
        ? ownerAccess?.pin || role.pin
        : emp?.code || role.pin
    );
    setRoleNewPinDraft('');
    setRoleConfirmPinDraft('');
    setRoleDescDraft(role.description);
    setRoleError('');
    setRoleModalOpen(true);
  };

  const saveRoleModal = async (e: React.FormEvent) => {
    e.preventDefault();
    setRoleError('');
    const cleanRoleName = roleNameDraft.trim();
    const cleanEmpName = roleEmployeeNameDraft.trim() || cleanRoleName;
    const cleanEmail = roleEmailDraft.trim().toLowerCase();
    const wantsNewPin = roleNewPinDraft.length > 0 || roleConfirmPinDraft.length > 0;

    if (!cleanRoleName) {
      setRoleError(t('Veuillez saisir un nom de rôle.', 'يرجى إدخال اسم الدور.', 'Please enter a role name.'));
      return;
    }
    if (wantsNewPin && roleNewPinDraft !== roleConfirmPinDraft) {
      setRoleError('Les codes ne correspondent pas');
      return;
    }

    const finalCodeRaw = (wantsNewPin ? roleNewPinDraft : rolePinDraft).trim().toUpperCase();
    if (finalCodeRaw.length < 2 || finalCodeRaw.length > 32) {
      setRoleError(
        t(
          'Le code PIN doit contenir entre 2 et 32 caractères (ex : 2222, 9999, EMP-001).',
          'يجب أن يتكون الرمز من 2 إلى 32 حرفًا أو رقمًا.',
          'PIN / code must be 2 to 32 characters.'
        )
      );
      return;
    }

    setRoleSaving(true);

    if (editingRole) {
      if (editingRole.isOwner) {
        if (wantsNewPin) {
          const currentOwnerPin = (ownerAccess?.pin || editingRole.pin || '1111').trim().toUpperCase();
          const enteredCurrentPin = rolePinDraft.trim().toUpperCase();
          if (enteredCurrentPin !== currentOwnerPin) {
            setRoleSaving(false);
            setRoleError('Code PIN actuel incorrect.');
            return;
          }
        }
        const ownerNewPassword =
          wantsNewPin && roleNewPinDraft.trim().length >= 4 ? roleNewPinDraft.trim() : undefined;
        const res = await updateOwnerAccess({
          name: cleanEmpName,
          email: cleanEmail || ownerAccess?.email || 'belhajsudd@gmail.com',
          pin: finalCodeRaw,
          roleLabel: cleanRoleName,
          ...(ownerNewPassword ? { newPassword: ownerNewPassword } : {}),
        });
        if (!res.ok) {
          setRoleSaving(false);
          setRoleError(res.error || 'Erreur lors de la mise à jour.');
          return;
        }
      } else {
        const targetRole: EmployeeAccess['role'] =
          editingRole.mappedUserRole && editingRole.mappedUserRole !== 'owner'
            ? editingRole.mappedUserRole
            : 'worker';

        if (editingEmployeeId) {
          const res = await updateEmployeeAccess(editingEmployeeId, {
            roleId: editingRole.id,
            name: cleanEmpName,
            email: cleanEmail || undefined,
            code: finalCodeRaw,
            role: targetRole,
          });
          if (!res.ok) {
            setRoleSaving(false);
            setRoleError(res.error || 'Erreur lors de la mise à jour.');
            return;
          }
        } else {
          const res = await createEmployeeAccess({
            id: `ec-role-${editingRole.id}`,
            roleId: editingRole.id,
            name: cleanEmpName,
            email: cleanEmail || undefined,
            code: finalCodeRaw,
            role: targetRole,
          });
          if (!res.ok) {
            setRoleSaving(false);
            setRoleError(res.error || 'Erreur lors de la création.');
            return;
          }
        }
      }

      const next: StoredRolesState = {
        ...rolesStore,
        roles: rolesStore.roles.map((r) =>
          r.id === editingRole.id
            ? {
                ...r,
                name: cleanRoleName,
                arName: cleanRoleName !== r.name ? undefined : r.arName,
                email: cleanEmail || undefined,
                pin: finalCodeRaw,
                description: roleDescDraft.trim() || r.description,
              }
            : r
        ),
      };
      saveRolesStore(next);

      // Keep local state.users aligned too so legacy views stay consistent
      const primaryUser = findPrimaryUserForRole(editingRole, state.users, rolesStore);
      setState((prev) => ({
        ...prev,
        users: prev.users.map((u) => {
          const isPrimary = primaryUser ? u.id === primaryUser.id : u.pin === editingRole.pin;
          if (isPrimary) {
            return { ...u, name: cleanEmpName, email: cleanEmail || u.email, pin: finalCodeRaw, roleLabel: cleanRoleName };
          }
          return u;
        }),
      }));

      addSecurityLog('Rôles & Permissions', `Rôle synchronisé : ${cleanRoleName} (${cleanEmpName} — ${finalCodeRaw})`);
      showToast(
        t(
          'Email et Code mis à jour partout (Connexion + Rôles + Employés)',
          'تم تحديث البريد والرمز في كل الصفحات فورًا',
          'Email and Code updated everywhere immediately'
        ),
        'success'
      );
    } else {
      const newId = `role-${Date.now()}`;
      const res = await createEmployeeAccess({
        id: `ec-role-${newId}`,
        roleId: newId,
        name: cleanEmpName,
        email: cleanEmail || undefined,
        code: finalCodeRaw,
        role: 'worker',
      });
      if (!res.ok) {
        setRoleSaving(false);
        setRoleError(res.error || 'Erreur lors de la création.');
        return;
      }

      const newRole: UnifiedRoleDef = {
        id: newId,
        name: cleanRoleName,
        email: cleanEmail || undefined,
        pin: finalCodeRaw,
        description: roleDescDraft.trim() || 'Rôle personnalisé.',
        mappedUserRole: 'worker',
        isSystem: false,
        isOwner: false,
      };
      const next: StoredRolesState = {
        ...rolesStore,
        roles: [...rolesStore.roles, newRole],
        permissions: {
          ...rolesStore.permissions,
          [newId]: buildEmptyModuleMap(),
        },
        userRoleAssignments: {
          ...rolesStore.userRoleAssignments,
        },
      };
      saveRolesStore(next);
      setSelectedRoleId(newId);
      addSecurityLog('Rôles & Permissions', `Nouveau rôle créé : ${cleanRoleName} (${finalCodeRaw})`);
    }

    setRoleSaving(false);
    setRoleModalOpen(false);
    setEditingRole(null);
    setEditingEmployeeId(null);
    setRoleError('');
  };

  const deleteCustomRole = (role: UnifiedRoleDef) => {
    if (role.isSystem || role.isOwner) return;
    const remainingRoles = rolesStore.roles.filter((r) => r.id !== role.id);
    const nextPerms = { ...rolesStore.permissions };
    delete nextPerms[role.id];
    const nextAssign = { ...rolesStore.userRoleAssignments };
    Object.keys(nextAssign).forEach((uid) => {
      if (nextAssign[uid] === role.id) delete nextAssign[uid];
    });
    const next: StoredRolesState = {
      roles: remainingRoles,
      permissions: nextPerms,
      userRoleAssignments: nextAssign,
    };
    saveRolesStore(next);
    deleteEmployeeAccess(`ec-role-${role.id}`).catch(() => {});
    deleteEmployeeRoleFromFirestore(role.id).catch(() => {});
    setState((prev) => ({
      ...prev,
      users: prev.users.filter((u) => u.id !== `u-${role.id}`),
    }));
    setSelectedRoleId(remainingRoles[0]?.id || 'owner');
    showToast(t('Rôle supprimé', 'تم حذف الدور', 'Role deleted'), 'info');
  };

  const assignUserToSelectedRole = (user: UserAccount) => {
    const next: StoredRolesState = {
      ...rolesStore,
      userRoleAssignments: {
        ...rolesStore.userRoleAssignments,
        [user.id]: selectedRole.id,
      },
    };
    saveRolesStore(next);
    setState((prev) => ({
      ...prev,
      users: prev.users.map((u) =>
        u.id === user.id ? { ...u, roleLabel: selectedRole.name } : u
      ),
    }));
    addSecurityLog('Rôles & Permissions', `${user.name} affecté au rôle ${selectedRole.name}`);
    showToast(
      t(
        `${user.name} affecté au rôle ${selectedRole.name}`,
        `تم تعيين ${user.name} في دور ${displayRoleName(selectedRole)}`,
        `${user.name} assigned to ${selectedRole.name}`
      ),
      'success'
    );
    setAssignModalOpen(false);
  };

  const actionCols: { key: PermAction; label: string; ar: string }[] = [
    { key: 'view', label: 'Voir', ar: 'عرض' },
    { key: 'create', label: 'Créer', ar: 'إنشاء' },
    { key: 'edit', label: 'Modifier', ar: 'تعديل' },
    { key: 'delete', label: 'Supprimer', ar: 'حذف' },
    { key: 'export', label: 'Exporter / Imprimer', ar: 'تصدير / طباعة' },
  ];

  const handleSaveQuickAdminCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setQuickAdminError('');
    setQuickAdminSuccess('');
    const cleanCode = quickAdminCode.trim();
    if (cleanCode.length < 4 || cleanCode.length > 128) {
      setQuickAdminError(
        t(
          'Entrez un nouveau code Admin (au moins 4 caractères).',
          'أدخل رمز مدير جديد (4 أحرف أو أرقام على الأقل).',
          'Enter a new Admin code (at least 4 characters).'
        )
      );
      return;
    }

    setQuickAdminSaving(true);
    const ownerPinForCard = cleanCode.length <= 32 ? cleanCode.toUpperCase() : ownerAccess?.pin || '1111';
    const res = await updateOwnerAccess({
      name: ownerAccess?.name || 'Admin STE BELHAJ SUD',
      email: ownerAccess?.email || 'belhajsudd@gmail.com',
      pin: ownerPinForCard,
      phone: ownerAccess?.phone,
      roleLabel: ownerAccess?.roleLabel || 'Propriétaire',
      newPassword: cleanCode,
    });
    setQuickAdminSaving(false);

    if (!res.ok) {
      setQuickAdminError(res.error || 'Erreur lors de l’enregistrement.');
      return;
    }

    setQuickAdminCode('');
    setQuickAdminSuccess('Code Admin enregistré');
    addSecurityLog('Rôles & Permissions', 'Nouveau Code Admin enregistré');
  };

  return (
    <div className="space-y-4 text-[13px] leading-[1.5] text-[#000000]">
      {/* BLOC ADMIN : NOUVEAU CODE ADMIN */}
      <form
        onSubmit={handleSaveQuickAdminCode}
        className="bg-white rounded-[12px] border border-[#E2EAF4] shadow-[0_4px_16px_rgba(15,42,74,0.06)] p-5 space-y-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-[16px] font-bold text-[#0F2A4A] inline-flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-[#FF7A00] shrink-0" />
              <span>{t('Code de connexion ADMIN', 'رمز دخول المدير', 'ADMIN Login Code')}</span>
            </h2>
            <p className="text-[12px] text-[#5A6B7A]">
              {t(
                'Tapez vous-même votre nouveau code pour vous connecter avec votre Email Admin (sans email ni SMS).',
                'اكتب رمزك الجديد بنفسك لتسجيل الدخول ببريد المدير (بدون بريد أو رسالة SMS).',
                'Type your own new code to sign in with your Admin Email (no email or SMS).'
              )}
            </p>
          </div>
          <span className="px-2.5 py-1 rounded-[8px] bg-[#F2F6FC] border border-[#D6E2F0] text-[12px] font-semibold text-[#0F2A4A]" dir="ltr">
            {ownerAccess?.email || 'belhajsudd@gmail.com'}
          </span>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-end gap-3">
          <div className="flex-1 space-y-1">
            <label
              htmlFor="mx-quick-admin-code"
              className="block text-[12px] font-semibold text-[#1A3A7A]"
            >
              Nouveau Code Admin
            </label>
            <div className="flex items-center h-10 px-3 rounded-[8px] border-2 border-[#D6E2F0] focus-within:border-[#FF7A00] bg-white transition-colors">
              <input
                id="mx-quick-admin-code"
                type={showQuickAdminCode ? 'text' : 'password'}
                autoComplete="new-password"
                dir="ltr"
                value={quickAdminCode}
                onChange={(e) => {
                  setQuickAdminCode(e.target.value);
                  setQuickAdminError('');
                  setQuickAdminSuccess('');
                }}
                placeholder="Ex : 2026 ou moncode"
                className="w-full border-none outline-none bg-transparent text-[14px] font-semibold text-[#0F2A4A]"
              />
              <button
                type="button"
                onClick={() => setShowQuickAdminCode((v) => !v)}
                aria-label={showQuickAdminCode ? 'Masquer' : 'Afficher'}
                className="text-[#64748B] hover:text-[#0F2A4A] p-1 shrink-0 cursor-pointer"
              >
                {showQuickAdminCode ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={quickAdminSaving}
            className="h-10 px-5 rounded-[8px] bg-[#FF7A00] hover:bg-[#E86E00] disabled:opacity-60 text-white text-[13px] font-bold inline-flex items-center justify-center gap-2 cursor-pointer transition-colors shrink-0"
          >
            <Save className="w-4 h-4 shrink-0" />
            <span>
              {quickAdminSaving ? t('Enregistrement...', 'جاري الحفظ...', 'Saving...') : 'Enregistrer le nouveau code'}
            </span>
          </button>
        </div>

        {quickAdminSuccess && (
          <div className="px-3.5 py-2.5 rounded-[8px] bg-[#ECFDF5] border border-[#16A34A]/35 text-[#15803D] text-[13px] font-bold inline-flex items-center gap-2">
            <Check className="w-4 h-4 shrink-0" />
            <span>{quickAdminSuccess}</span>
          </div>
        )}

        {quickAdminError && (
          <div className="px-3.5 py-2.5 rounded-[8px] bg-[#FFF4E8] border border-[#FF7A00]/40 text-[#C2410C] text-[12px] font-semibold">
            {quickAdminError}
          </div>
        )}
      </form>

      {/* BLOC 1 : LES 6 RÔLES UNIFIÉS (+ RÔLES PERSONNALISÉS) */}
      <div className="bg-white rounded-[12px] border border-[#E2EAF4] shadow-[0_4px_16px_rgba(15,42,74,0.06)] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-[18px] font-bold text-[#0F2A4A]">
              {t('Rôles & Permissions', 'الأدوار والصلاحيات', 'Roles & Permissions')}
            </h2>
            <p className="text-[13px] text-[#5A6B7A]">
              {t(
                'Liste unique synchronisée avec la page de connexion (PIN + permissions appliquées immédiatement).',
                'قائمة موحّدة مرتبطة مباشرة بصفحة الدخول (الرمز والصلاحيات تُطبَّق فورًا).',
                'Single list synced directly with the Login page (PINs & permissions apply immediately).'
              )}
            </p>
          </div>
          <button
            type="button"
            onClick={openCreateRole}
            className="h-9 px-4 rounded-[8px] bg-[#FF7A00] hover:opacity-95 text-white text-[13px] font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-opacity shrink-0"
          >
            <Plus className="w-4 h-4 shrink-0" />
            <span>{t('Nouveau rôle', 'دور جديد', 'New role')}</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {rolesStore.roles.map((r) => {
            const active = r.id === selectedRole.id;
            const roleMembers = getEmployeesForRole(r);
            const userCount = roleMembers.length;
            const livePin = getLiveCodeForRole(r);
            const primaryEmail = r.isOwner
              ? ownerAccess?.email || r.email || 'belhajsudd@gmail.com'
              : roleMembers[0]?.email || r.email;
            return (
              <div
                key={r.id}
                role="button"
                tabIndex={0}
                onClick={() => setSelectedRoleId(r.id)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setSelectedRoleId(r.id);
                  }
                }}
                className={`rounded-[12px] border p-4 flex flex-col justify-between gap-3 cursor-pointer transition-colors ${
                  active
                    ? 'bg-[#0F2A4A] text-white border-[#0F2A4A]'
                    : 'bg-white text-[#0F2A4A] border-[#E2EAF4] hover:bg-[#F2F6FC]'
                }`}
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[15px] font-bold truncate">{displayRoleName(r)}</span>
                    <span
                      className={`px-2 py-0.5 rounded-[6px] text-[12px] font-bold tabular-nums shrink-0 inline-flex items-center gap-1 ${
                        active ? 'bg-[#FF7A00] text-white' : 'bg-[#FFF4E8] text-[#FF7A00] border border-[#FF7A00]/30'
                      }`}
                    >
                      <KeyRound className="w-3 h-3 shrink-0" />
                      {livePin}
                    </span>
                  </div>
                  {primaryEmail && (
                    <div className={`text-[11px] truncate ${active ? 'text-white/80' : 'text-[#5A6B7A]'}`} dir="ltr">
                      {primaryEmail}
                    </div>
                  )}
                  <div className={`text-[12px] font-medium flex items-center gap-2 ${active ? 'text-white/80' : 'text-[#5A6B7A]'}`}>
                    <span>
                      {userCount} {t(userCount > 1 ? 'utilisateurs' : 'utilisateur', 'مستخدم', userCount > 1 ? 'users' : 'user')}
                    </span>
                    {r.isOwner && (
                      <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${active ? 'bg-white/20 text-white' : 'bg-[#F2F6FC] text-[#0F2A4A]'}`}>
                        Admin
                      </span>
                    )}
                  </div>
                  <p className={`text-[12px] leading-snug ${active ? 'text-white/85' : 'text-[#5A6B7A]'}`}>
                    {r.description}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      openEditRole(r);
                    }}
                    className={`h-8 px-3 rounded-[8px] border text-[12px] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors flex-1 ${
                      active
                        ? 'bg-white text-[#0F2A4A] border-white hover:bg-[#F2F6FC]'
                        : 'bg-[#F2F6FC] text-[#0F2A4A] border-[#E2EAF4] hover:bg-[#E8F0FA]'
                    }`}
                  >
                    <Pencil className="w-3.5 h-3.5 shrink-0" />
                    <span>{t('Modifier', 'تعديل', 'Edit')}</span>
                  </button>
                  {!r.isSystem && !r.isOwner && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        deleteCustomRole(r);
                      }}
                      title={t('Supprimer ce rôle', 'حذف هذا الدور', 'Delete role')}
                      className={`h-8 w-8 rounded-[8px] border inline-flex items-center justify-center cursor-pointer transition-colors shrink-0 ${
                        active
                          ? 'bg-white/15 text-white border-white/30 hover:bg-red-500 hover:border-red-500'
                          : 'bg-[#F2F6FC] text-red-600 border-[#E2EAF4] hover:bg-red-50'
                      }`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* BLOC 2 : TABLEAU DES PERMISSIONS */}
      <div className="bg-white rounded-[12px] border border-[#E2EAF4] shadow-[0_4px_16px_rgba(15,42,74,0.06)] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-[18px] font-bold text-[#0F2A4A] inline-flex flex-wrap items-center gap-2">
              <span>
                {t(
                  `Permissions pour le rôle : ${selectedRole.name}`,
                  `صلاحيات الدور : ${displayRoleName(selectedRole)}`,
                  `Permissions for role: ${selectedRole.name}`
                )}
              </span>
              <span className="px-2 py-0.5 rounded-[6px] bg-[#FFF4E8] text-[#FF7A00] border border-[#FF7A00]/30 text-[12px] font-bold tabular-nums">
                PIN {getLiveCodeForRole(selectedRole)}
              </span>
            </h2>
            {selectedRole.id === 'driver' && (
              <p className="text-[12px] font-semibold text-[#FF7A00]">
                {t('Le Chauffeur voit uniquement ses Livraisons et Commandes.', 'السائق يرى فقط توصيلاته وطلباته.', 'Driver sees only their Deliveries and Orders.')}
              </p>
            )}
            {selectedRole.id === 'worker' && (
              <p className="text-[12px] font-semibold text-[#FF7A00]">
                {t('Le Gardien est en lecture seule sur Tableau de bord et Stock.', 'الحارس يملك حق العرض فقط في لوحة التحكم والمخزون.', 'Guard has read-only access to Dashboard and Stock.')}
              </p>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={checkAll}
              className="h-8 px-3 rounded-[8px] border border-[#E2EAF4] bg-[#F2F6FC] hover:bg-[#E8F0FA] text-[#0F2A4A] text-[12px] font-semibold cursor-pointer transition-colors"
            >
              {t('Tout cocher', 'تحديد الكل', 'Check all')}
            </button>
            <button
              type="button"
              onClick={uncheckAll}
              className="h-8 px-3 rounded-[8px] border border-[#E2EAF4] bg-[#F2F6FC] hover:bg-[#E8F0FA] text-[#0F2A4A] text-[12px] font-semibold cursor-pointer transition-colors"
            >
              {t('Tout décocher', 'إلغاء تحديد الكل', 'Uncheck all')}
            </button>
          </div>
        </div>

        <div className="overflow-x-auto rounded-[8px] border border-[#E2EAF4]">
          <table className="w-full text-start border-collapse text-[13px]">
            <thead>
              <tr className="bg-[#0F2A4A]">
                <th className="py-2.5 px-4 text-start text-[12px] font-bold text-white min-w-[180px]">
                  {t('Module', 'الوحدة', 'Module')}
                </th>
                {actionCols.map((col) => (
                  <th key={col.key} className="py-2.5 px-3 text-center text-[12px] font-bold text-white whitespace-nowrap">
                    {t(col.label, col.ar, col.label)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {ROLE_MODULES.map((mod, idx) => {
                const rowPerm = draftPerms[mod.id] || EMPTY_PERM;
                const lockedRow = Boolean(selectedRole.isOwner && mod.id === 'settings');
                return (
                  <tr
                    key={mod.id}
                    className={`border-b border-[#E2EAF4] last:border-0 ${idx % 2 === 0 ? 'bg-white' : 'bg-[#F2F6FC]'}`}
                  >
                    <td className="py-3 px-4 font-semibold text-[#0F2A4A]">
                      <div className="inline-flex items-center gap-2">
                        <span>{t(mod.label, mod.ar, mod.label)}</span>
                        {lockedRow && (
                          <Lock className="w-3.5 h-3.5 text-[#FF7A00] shrink-0" />
                        )}
                      </div>
                    </td>
                    {actionCols.map((col) => {
                      const checked = Boolean(rowPerm[col.key]);
                      return (
                        <td key={col.key} className="py-3 px-3 text-center">
                          <button
                            type="button"
                            disabled={lockedRow}
                            onClick={() => togglePerm(mod.id, col.key)}
                            aria-label={`${mod.label} — ${col.label}`}
                            title={lockedRow ? 'Verrouillé pour Propriétaire' : `${mod.label} : ${col.label}`}
                            className={`w-7 h-7 mx-auto rounded-[8px] border-2 inline-flex items-center justify-center transition-colors ${
                              checked
                                ? 'bg-[#FF7A00] border-[#FF7A00] text-white'
                                : 'bg-white border-[#CBD5E1] hover:border-[#FF7A00]'
                            } ${lockedRow ? 'cursor-not-allowed opacity-85' : 'cursor-pointer'}`}
                          >
                            {checked && <Check className="w-4 h-4 stroke-[3]" />}
                          </button>
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="flex justify-end pt-1">
          <button
            type="button"
            onClick={savePermissions}
            className="h-9 px-5 rounded-[8px] bg-[#FF7A00] hover:opacity-95 text-white text-[13px] font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-opacity"
          >
            <Save className="w-4 h-4 shrink-0" />
            <span>{t('Enregistrer les permissions', 'حفظ الصلاحيات', 'Save permissions')}</span>
          </button>
        </div>
      </div>

      {/* BLOC 3 : UTILISATEURS DE CE RÔLE */}
      <div className="bg-white rounded-[12px] border border-[#E2EAF4] shadow-[0_4px_16px_rgba(15,42,74,0.06)] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-[18px] font-bold text-[#0F2A4A] inline-flex items-center gap-2">
            <Users className="w-5 h-5 text-[#FF7A00] shrink-0" />
            <span>
              {t(
                `Utilisateurs avec le rôle ${selectedRole.name}`,
                `المستخدمون بدور ${displayRoleName(selectedRole)}`,
                `Users with role ${selectedRole.name}`
              )}
            </span>
          </h2>
          <button
            type="button"
            onClick={() => setAssignModalOpen(true)}
            className="h-9 px-4 rounded-[8px] border border-[#0F2A4A] bg-white hover:bg-[#F2F6FC] text-[#0F2A4A] text-[13px] font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors shrink-0"
          >
            <UserPlus className="w-4 h-4 shrink-0" />
            <span>{t('Affecter un utilisateur à ce rôle', 'تعيين مستخدم لهذا الدور', 'Assign user to this role')}</span>
          </button>
        </div>

        <div className="overflow-x-auto rounded-[8px] border border-[#E2EAF4]">
          <table className="w-full text-start border-collapse text-[13px]">
            <thead>
              <tr className="bg-[#0F2A4A]">
                <th className="py-2.5 px-4 text-center text-[12px] font-bold text-white w-16">
                  {t('Photo', 'صورة', 'Photo')}
                </th>
                <th className="py-2.5 px-4 text-start text-[12px] font-bold text-white">
                  {t('Nom', 'الاسم', 'Name')}
                </th>
                <th className="py-2.5 px-4 text-center text-[12px] font-bold text-white">
                  {t('PIN', 'الرمز', 'PIN')}
                </th>
                <th className="py-2.5 px-4 text-start text-[12px] font-bold text-white">
                  {t('Email / Tél', 'البريد / الهاتف', 'Email / Phone')}
                </th>
                <th className="py-2.5 px-4 text-start text-[12px] font-bold text-white whitespace-nowrap">
                  {t('Dernier accès', 'آخر دخول', 'Last Access')}
                </th>
                <th className="py-2.5 px-4 text-center text-[12px] font-bold text-white whitespace-nowrap">
                  {t('Statut', 'الحالة', 'Status')}
                </th>
              </tr>
            </thead>
            <tbody>
              {selectedRoleMembers.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-6 px-4 text-center text-[#5A6B7A]">
                    {t(
                      'Aucun utilisateur affecté à ce rôle.',
                      'لا يوجد مستخدمون في هذا الدور.',
                      'No users assigned to this role.'
                    )}
                  </td>
                </tr>
              ) : (
                selectedRoleMembers.map((u, idx) => {
                  const initials = u.name
                    .split(' ')
                    .filter(Boolean)
                    .slice(0, 2)
                    .map((p) => p[0]?.toUpperCase() || '')
                    .join('');
                  const matchedEmp = !u.isOwner ? employeeCodes.find((e) => e.id === u.id) : undefined;
                  return (
                    <tr
                      key={u.id}
                      className={`border-b border-[#E2EAF4] last:border-0 ${idx % 2 === 0 ? 'bg-white' : 'bg-[#F2F6FC]'}`}
                    >
                      <td className="py-2.5 px-4 text-center">
                        <div className="w-8 h-8 mx-auto rounded-full bg-[#0F2A4A] text-white text-[11px] font-bold flex items-center justify-center overflow-hidden">
                          {initials || 'U'}
                        </div>
                      </td>
                      <td className="py-2.5 px-4 font-semibold text-[#0F2A4A]">{u.name}</td>
                      <td className="py-2.5 px-4 text-center tabular-nums font-bold text-[#FF7A00]">{u.code}</td>
                      <td className="py-2.5 px-4 text-[#5A6B7A]" dir="ltr">{u.email || u.phone || '—'}</td>
                      <td className="py-2.5 px-4 text-[#5A6B7A] tabular-nums whitespace-nowrap">
                        {u.lastLogin}
                      </td>
                      <td className="py-2.5 px-4 text-center whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => openEditRole(selectedRole, matchedEmp)}
                          className="h-7 px-2.5 rounded-lg bg-[#F2F6FC] hover:bg-[#FF7A00] text-[#0F2A4A] hover:text-white border border-[#E2EAF4] text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors"
                        >
                          <Pencil className="w-3 h-3" />
                          <span>{t('Modifier', 'تعديل', 'Edit')}</span>
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Unified Create / Edit Role Modal (synced with Login + Employees!) */}
      {roleModalOpen && (
        <ModalPortal
          onClose={() => setRoleModalOpen(false)}
          ariaLabel={editingRole ? 'Modifier le rôle' : 'Nouveau rôle'}
          overlayClassName="bg-[#0F2A4A]/55 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <form
            onSubmit={saveRoleModal}
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-[12px] border border-[#E2EAF4] shadow-2xl w-full max-w-lg p-5 space-y-3.5 text-[13px] max-h-[92vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#E2EAF4]">
              <h3 className="text-[18px] font-bold text-[#0F2A4A]">
                {editingRole ? t('Modifier le rôle & accès', 'تعديل الدور وبيانات الدخول', 'Edit role & access') : t('Nouveau rôle', 'دور جديد', 'New role')}
              </h3>
              <ModalCloseButton onClick={() => setRoleModalOpen(false)} label={t('Fermer', 'إغلاق', 'Close')} />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block space-y-1">
                <span className="text-[12px] font-semibold text-[#1A3A7A]">
                  {t('Nom du rôle', 'اسم الدور', 'Role name')}
                </span>
                <input
                  required
                  value={roleNameDraft}
                  onChange={(e) => {
                    setRoleNameDraft(e.target.value);
                    setRoleError('');
                  }}
                  placeholder={t('Propriétaire / Secrétaire / Commercial...', 'المالك / سكرتيرة / تجاري...', 'Owner / Secretary / Sales...')}
                  className="w-full h-9 px-3 rounded-[8px] border border-[#E2EAF4] bg-white text-[13px] text-[#000000] focus:outline-none focus:border-[#0F2A4A]"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-[12px] font-semibold text-[#1A3A7A]">
                  {t('Nom de l’employé', 'اسم الموظف', 'Employee name')}
                </span>
                <input
                  required
                  value={roleEmployeeNameDraft}
                  onChange={(e) => {
                    setRoleEmployeeNameDraft(e.target.value);
                    setRoleError('');
                  }}
                  placeholder="Ahmed"
                  className="w-full h-9 px-3 rounded-[8px] border border-[#E2EAF4] bg-white text-[13px] text-[#000000] focus:outline-none focus:border-[#0F2A4A]"
                />
              </label>
            </div>

            <label className="block space-y-1">
              <span className="text-[12px] font-semibold text-[#1A3A7A] inline-flex items-center gap-1.5">
                <Mail className="w-3.5 h-3.5 text-[#FF7A00]" />
                {t('Email de l’employé (modifiable)', 'بريد الموظف (قابل للتعديل)', 'Employee email (editable)')}
              </span>
              <input
                type="email"
                dir="ltr"
                value={roleEmailDraft}
                onChange={(e) => {
                  setRoleEmailDraft(e.target.value);
                  setRoleError('');
                }}
                placeholder="ahmed@gmail.com"
                className="w-full h-9 px-3 rounded-[8px] border border-[#E2EAF4] bg-white text-[13px] text-[#000000] focus:outline-none focus:border-[#0F2A4A]"
              />
            </label>

            <label className="block space-y-1">
              <span className="text-[12px] font-semibold text-[#1A3A7A] inline-flex items-center gap-1.5">
                <KeyRound className="w-3.5 h-3.5 text-[#FF7A00]" />
                {t('Code PIN actuel (modifiable)', 'رمز PIN الحالي (قابل للتعديل)', 'Current PIN code (editable)')}
              </span>
              <input
                required={roleNewPinDraft.length === 0 && roleConfirmPinDraft.length === 0}
                dir="ltr"
                value={rolePinDraft}
                onChange={(e) => {
                  setRolePinDraft(e.target.value.toUpperCase());
                  setRoleError('');
                }}
                placeholder="2222"
                className="w-full h-10 px-3 rounded-[8px] border-2 border-[#D6E2F0] bg-white text-[15px] font-bold tracking-[0.15em] tabular-nums text-[#0F2A4A] focus:outline-none focus:border-[#FF7A00]"
              />
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 rounded-[10px] bg-[#F2F6FC] border border-[#D6E2F0]">
              <label className="block space-y-1">
                <span className="text-[12px] font-semibold text-[#475569]">
                  {editingRole?.isOwner
                    ? t('Nouveau Code PIN / Mot de passe Admin', 'رمز أو كلمة مرور الإدارة الجديدة', 'New Admin PIN / Password')
                    : t('Nouveau Code PIN', 'رمز PIN الجديد', 'New PIN Code')}
                </span>
                <input
                  dir="ltr"
                  value={roleNewPinDraft}
                  onChange={(e) => {
                    setRoleNewPinDraft(
                      editingRole?.isOwner ? e.target.value : e.target.value.toUpperCase()
                    );
                    setRoleError('');
                  }}
                  placeholder={editingRole?.isOwner ? t('4+ caractères pour changer le code', '4+ أحرف لتغيير الرمز', '4+ chars to update code') : t('Ex : 9999', 'مثال: 9999', 'e.g. 9999')}
                  className="w-full h-9 px-3 rounded-[8px] border border-[#E2EAF4] bg-white text-[14px] font-bold tabular-nums text-[#0F2A4A] focus:outline-none focus:border-[#FF7A00]"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-[12px] font-semibold text-[#475569]">
                  {editingRole?.isOwner
                    ? t('Confirmer Nouveau Code / Mot de passe', 'تأكيد الرمز / كلمة المرور الجديدة', 'Confirm New Code / Password')
                    : t('Confirmer Nouveau Code PIN', 'تأكيد رمز PIN الجديد', 'Confirm New PIN Code')}
                </span>
                <input
                  dir="ltr"
                  value={roleConfirmPinDraft}
                  onChange={(e) => {
                    setRoleConfirmPinDraft(
                      editingRole?.isOwner ? e.target.value : e.target.value.toUpperCase()
                    );
                    setRoleError('');
                  }}
                  placeholder={editingRole?.isOwner ? t('Répéter le nouveau mot de passe', 'أعد كتابة كلمة المرور الجديدة', 'Repeat new password') : t('Ex : 9999', 'مثال: 9999', 'e.g. 9999')}
                  className="w-full h-9 px-3 rounded-[8px] border border-[#E2EAF4] bg-white text-[14px] font-bold tabular-nums text-[#0F2A4A] focus:outline-none focus:border-[#FF7A00]"
                />
              </label>
            </div>

            {editingRole?.isOwner && (
              <div className="px-3 py-2 rounded-[8px] bg-[#FFF4E8] border border-[#FF7A00]/35 text-[#9A3412] text-[11px] leading-relaxed">
                {t(
                  'Seul l’Admin peut changer ce code : saisissez 4 caractères ou plus dans « Nouveau Code PIN / Mot de passe Admin » pour remplacer immédiatement votre code de connexion (sans email de confirmation).',
                  'الإدارة فقط تغيّر هذا الرمز: أدخل 4 أحرف أو أكثر لتغيير رمز الدخول فورًا دون إرسال بريد.',
                  'Admin-only: enter 4+ characters to immediately replace your Admin login code with no email confirmation.'
                )}
              </div>
            )}

            <p className="text-[11px] text-[#64748B] leading-relaxed">
              {t(
                'Liste unique synchronisée : tout changement ici s’applique immédiatement sur la Connexion, Rôles & Permissions et la page Employés.',
                'قائمة موحّدة: كل تعديل هنا يُطبَّق فورًا على الدخول والأدوار وصفحة الموظفين.',
                'Single synced list: changes apply immediately across Login, Roles & Permissions, and Employees.'
              )}
            </p>

            {roleError && (
              <div className="px-3 py-2 rounded-[8px] bg-[#FFF4E8] border border-[#FF7A00]/40 text-[#C2410C] text-[12px] font-semibold">
                {roleError}
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2 border-t border-[#E2EAF4]">
              <button
                type="button"
                onClick={() => setRoleModalOpen(false)}
                className="h-9 px-4 rounded-[8px] border border-[#0F2A4A] bg-white text-[#0F2A4A] text-[13px] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <X className="w-4 h-4" />
                <span>{t('Annuler', 'إلغاء', 'Cancel')}</span>
              </button>
              <button
                type="submit"
                disabled={roleSaving}
                className="h-9 px-5 rounded-[8px] bg-[#FF7A00] hover:bg-[#E86E00] disabled:opacity-60 text-white text-[13px] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Save className="w-4 h-4" />
                <span>{roleSaving ? t('Enregistrement...', 'جاري الحفظ...', 'Saving...') : t('Enregistrer', 'حفظ', 'Save')}</span>
              </button>
            </div>
          </form>
        </ModalPortal>
      )}

      {/* Assign User Modal */}
      {assignModalOpen && (
        <ModalPortal
          onClose={() => setAssignModalOpen(false)}
          ariaLabel={t('Affecter un utilisateur', 'تعيين مستخدم', 'Assign user')}
          overlayClassName="bg-[#0F2A4A]/55 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-[12px] border border-[#E2EAF4] shadow-2xl w-full max-w-md p-5 space-y-4 text-[13px]"
          >
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#E2EAF4]">
              <h3 className="text-[18px] font-bold text-[#0F2A4A]">
                {t(`Affecter au rôle ${selectedRole.name}`, `تعيين في دور ${displayRoleName(selectedRole)}`, `Assign to ${selectedRole.name}`)}
              </h3>
              <ModalCloseButton onClick={() => setAssignModalOpen(false)} label={t('Fermer', 'إغلاق', 'Close')} />
            </div>
            <div className="space-y-2 max-h-72 overflow-y-auto">
              {state.users.map((u) => {
                const currentRoleId = resolveRoleIdForUser(u, rolesStore);
                const alreadyHere = currentRoleId === selectedRole.id;
                const currentRoleObj = rolesStore.roles.find((r) => r.id === currentRoleId);
                const currentRoleName = currentRoleObj ? displayRoleName(currentRoleObj) : '—';
                return (
                  <button
                    key={u.id}
                    type="button"
                    disabled={alreadyHere}
                    onClick={() => assignUserToSelectedRole(u)}
                    className={`w-full px-3.5 py-2.5 rounded-[8px] border text-start flex items-center justify-between gap-3 transition-colors ${
                      alreadyHere
                        ? 'bg-[#F2F6FC] border-[#E2EAF4] text-[#5A6B7A] cursor-not-allowed'
                        : 'bg-white border-[#E2EAF4] hover:border-[#FF7A00] hover:bg-[#FFF4E8] cursor-pointer'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-[#0F2A4A] truncate">{u.name}</div>
                      <div className="text-[11px] text-[#5A6B7A] truncate">
                        PIN {u.pin} · {u.email || u.phone || '—'} · {currentRoleName}
                      </div>
                    </div>
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold shrink-0 ${
                        alreadyHere ? 'bg-[#0F2A4A] text-white' : 'bg-[#FF7A00] text-white'
                      }`}
                    >
                      {alreadyHere ? t('Affecté', 'مُعيَّن', 'Assigned') : t('Choisir', 'اختيار', 'Select')}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </ModalPortal>
      )}
    </div>
  );
};
