import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  User as FirebaseUser,
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut,
} from 'firebase/auth';
import { auth } from '../firebase';
import {
  deleteEmployeeRoleFromFirestore,
  loadOwnerAccessFromFirestore,
  loadRolesFromFirestore,
  saveEmployeeRoleToFirestore,
  saveOwnerAccessToFirestore,
  testFirestoreConnection,
} from './utils/firestoreRoles';
import {
  AppState,
  BackupEntry,
  BusinessDocument,
  EmployeeAccess,
  Language,
  OwnerAccess,
  PageId,
  PermissionMatrix,
  Product,
  TaskPermissionKey,
  TaskPermissionsMap,
  UserAccount,
  UserRole,
} from './types';
import { INITIAL_PRODUCTS, INITIAL_STATE } from './seedData';
import { nowTimestamp } from './components/Brand';
import { formatDocNumberDisplay } from './utils/docCounters';
import {
  S2_COMMANDES_KEY,
  S2_SYNC_INTERVAL_MS,
  buildIncomingOrderNotifications,
  pullNewSite1Orders,
} from './utils/site1OrdersSync';
import {
  DEFAULT_TASK_PERMISSIONS,
  buildActorLabel,
  canRoleAccessPageWithTasks,
  formatShortTime,
  getFirstTaskPage,
  getLegacyMatrixForRole,
  getRoleShortTitle,
  getTaskDef,
  hasTaskPermission,
  normalizeTaskPermissions,
} from './utils/permissions';
import {
  getSavedLanguage,
  isRtlLanguage,
  LANGUAGE_OPTIONS,
  normalizeLanguage,
  saveLanguage,
  tr,
  translateTerm,
  getRoleLabel,
} from './i18n';
import {
  ROLES_STORAGE_KEY,
  ROLES_UPDATED_EVENT,
  StoredRolesState,
  buildEmptyModuleMap,
  canRoleDoAction,
  canRoleDoTask,
  canRoleViewPage,
  getFirstAccessiblePageForRole,
  getRoleDisplayName,
  loadRolesStore,
  saveRolesStore,
  resolveRoleForUser,
} from './utils/rolesStore';

const STORAGE_KEY = 'motorxia_erp_site2_v2_catalog';
const OWNER_ACCESS_STORAGE_KEY = 'motorxia_owner_access_v1';
const EMPLOYEE_CODES_STORAGE_KEY = 'motorxia_employee_codes_v1';
const ADMIN_EMAIL = 'belhajsudd@gmail.com';
const SYNC_KEYS: Array<keyof AppState> = [
  'products',
  'stockMovements',
  'sales',
  'documents',
  'orders',
  'clients',
  'workers',
  'suppliers',
  'distributors',
  'caisseHistory',
  'returns',
  'expenses',
  'deliveries',
  'contracts',
  'offers',
  'targets',
  'priceHistory',
  'notifications',
  'notes',
  'backups',
  'securityLogs',
  'settings',
  'taskPermissions',
];

const EMPLOYEE_SYNC_KEYS = new Set<keyof AppState>([
  'products',
  'stockMovements',
  'sales',
  'documents',
  'orders',
  'clients',
  'caisseHistory',
  'returns',
  'deliveries',
  'notifications',
]);

interface ServerSessionUser {
  id: string;
  name: string;
  email?: string;
  code?: string;
  role: UserRole;
  isAdmin: boolean;
  employeeId?: string;
}

const buildUserAccountFromSession = (
  u: ServerSessionUser,
  taskPermissions: TaskPermissionsMap
): UserAccount => ({
  id: u.id,
  name: u.name,
  role: u.isAdmin ? 'owner' : u.role,
  roleLabel: u.isAdmin ? 'Admin' : u.code ? `Employé (${u.code})` : 'Employé',
  pin: u.isAdmin ? '1111' : '0000',
  phone: u.isAdmin ? '05 28 26 79 86' : '',
  email: u.email,
  city: 'Agadir',
  blocked: false,
  fingerprintEnabled: false,
  lastLogin: nowTimestamp(),
  permissions: getLegacyMatrixForRole(u.isAdmin ? 'owner' : u.role, taskPermissions),
  employeeCode: u.code,
});

export interface FocusTarget {
  page: PageId;
  id?: string;
  query?: string;
  nonce: number;
}

interface AppContextValue {
  state: AppState;
  setState: React.Dispatch<React.SetStateAction<AppState>>;
  currentUser: UserAccount | null;
  activePage: PageId;
  setActivePage: (page: PageId) => void;
  focusTarget: FocusTarget | null;
  setFocusTarget: (target: { page: PageId; id?: string; query?: string } | null) => void;
  clearFocusTarget: () => void;
  loginWithPin: (pin: string, method?: 'PIN' | 'Empreinte') => { ok: boolean; error?: string };
  adminEmail: string;
  adminSetupRequired: boolean;
  envPasswordConfigured: boolean;
  authStatusLoaded: boolean;
  setupAdmin: (email: string, password: string, confirmPassword: string) => Promise<{ ok: boolean; error?: string }>;
  loginAsAdmin: (email: string, password: string) => Promise<{ ok: boolean; error?: string }>;
  loginAsEmployee: (email: string, code: string) => Promise<{ ok: boolean; error?: string }>;
  loginAsEmployeeCode: (code: string) => Promise<{ ok: boolean; error?: string }>;
  loginWithFirebaseUser: (fbUser: FirebaseUser) => { ok: boolean; error?: string };
  sendFirebasePasswordReset: (email: string) => Promise<{ ok: boolean; error?: string }>;
  ownerAccess: OwnerAccess | null;
  updateOwnerAccess: (payload: {
    name: string;
    email: string;
    pin: string;
    phone?: string;
    roleLabel?: string;
    newPassword?: string;
  }) => Promise<{ ok: boolean; ownerAccess?: OwnerAccess; error?: string }>;
  employeeCodes: EmployeeAccess[];
  nextEmployeeCode: string;
  createEmployeeAccess: (payload: {
    id?: string;
    roleId?: string;
    name: string;
    email?: string;
    code?: string;
    phone?: string;
    role: EmployeeAccess['role'];
  }) => Promise<{ ok: boolean; employee?: EmployeeAccess; error?: string }>;
  updateEmployeeAccess: (
    id: string,
    payload: {
      roleId?: string;
      name: string;
      email?: string;
      code: string;
      phone?: string;
      role?: EmployeeAccess['role'];
    }
  ) => Promise<{ ok: boolean; employee?: EmployeeAccess; error?: string }>;
  deleteEmployeeAccess: (id: string) => Promise<{ ok: boolean; error?: string }>;
  logout: () => void;
  canAccessPage: (page: PageId, user?: UserAccount | null) => boolean;
  canDo: (task: TaskPermissionKey, user?: UserAccount | null) => boolean;
  taskPermissions: TaskPermissionsMap;
  toggleTaskPermission: (task: TaskPermissionKey, role: UserRole) => void;
  resetTaskPermissionsToOwnerOnly: () => void;
  logTaskActivity: (action: string, details: string) => void;
  canSeeFinance: boolean; // Profit, purchase prices, expenses, net profit
  canSeeSalaries: boolean;
  isOwner: boolean;
  requireOwner: () => boolean;
  toast: { message: string; type: 'info' | 'success' | 'error' } | null;
  showToast: (message: string, type?: 'info' | 'success' | 'error', durationMs?: number) => void;
  registerBackInterceptor: (fn: () => boolean) => () => void;
  printDoc: BusinessDocument | null;
  setPrintDoc: (doc: BusinessDocument | null) => void;
  addSecurityLog: (action: string, details: string) => void;
  triggerBackup: (destination: BackupEntry['destination'], trigger: BackupEntry['trigger']) => void;
  exportFullExcel: () => void;
  exportReportExcel: (rows: Record<string, string | number>[], sheetName: string) => void;
  language: Language;
  setLanguage: (lang: Language) => void;
  toggleLanguage: () => void;
  toggleDarkMode: () => void;
  hideNumbers: boolean;
  toggleHideNumbers: () => void;
  t: (fr: string, ar: string, en?: string) => string;
  getStockLevel: (p: Product) => { label: string; color: 'green' | 'yellow' | 'red' | 'blue'; total: number };
  resetDemoData: () => void;
  rolesStore: StoredRolesState;
  activeRoleName: string;
}

const AppContext = createContext<AppContextValue | null>(null);

export const canUserAccessPage = (
  user: UserAccount | null,
  page: PageId,
  _taskPermissions: TaskPermissionsMap = DEFAULT_TASK_PERMISSIONS,
  rolesStore?: StoredRolesState
): boolean => canRoleViewPage(user, page, rolesStore || loadRolesStore());

export const defaultLandingPage = (
  role: UserRole,
  _taskPermissions: TaskPermissionsMap = DEFAULT_TASK_PERMISSIONS,
  user?: UserAccount | null,
  rolesStore?: StoredRolesState
): PageId => {
  const store = rolesStore || loadRolesStore();
  if (role === 'owner') return 'dashboard';
  const dummyUser = user || ({ role, blocked: false } as UserAccount);
  return getFirstAccessiblePageForRole(dummyUser, store) || 'notifications';
};

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [state, setState] = useState<AppState>(() => {
    const savedLang = getSavedLanguage();
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as Partial<AppState>;
        const rawSettings = {
          ...INITIAL_STATE.settings,
          ...(parsed.settings || {}),
          language: savedLang || normalizeLanguage(parsed.settings?.language),
        };
        const mergedSettings = {
          ...rawSettings,
          name:
            !rawSettings.name || /motorxia/i.test(rawSettings.name.trim())
              ? 'STE BELHAJ SUD'
              : rawSettings.name,
          driveFolder:
            !rawSettings.driveFolder || /motorxia/i.test(rawSettings.driveFolder.trim())
              ? 'STE BELHAJ SUD - Backup'
              : rawSettings.driveFolder,
        };
        const taskPermissions = normalizeTaskPermissions(parsed.taskPermissions);
        const rawUsers = Array.isArray(parsed.users) && parsed.users.length > 0 ? parsed.users : INITIAL_STATE.users;
        const normalizedUsers: UserAccount[] = rawUsers.map((u) => ({
          ...u,
          blocked: u.role === 'owner' ? false : Boolean(u.blocked),
          permissions: getLegacyMatrixForRole(u.role, taskPermissions),
        }));

        // Permanently never resurrect demo products from localStorage cache;
        // the server is the single source of truth for shared stock (starts empty []).
        return {
          ...INITIAL_STATE,
          ...parsed,
          taskPermissions,
          products: INITIAL_PRODUCTS,
          stockMovements: [],
          users: normalizedUsers,
          settings: mergedSettings,
        };
      }
    } catch {
      // Fallback to empty initial state
    }
    return {
      ...INITIAL_STATE,
      products: INITIAL_PRODUCTS,
      stockMovements: [],
      settings: {
        ...INITIAL_STATE.settings,
        language: savedLang,
      },
    };
  });

  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [sessionUser, setSessionUser] = useState<UserAccount | null>(null);
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [adminSetupRequired, setAdminSetupRequired] = useState<boolean>(false);
  const [envPasswordConfigured, setEnvPasswordConfigured] = useState<boolean>(false);
  const [adminEmail, setAdminEmail] = useState<string>(ADMIN_EMAIL);
  const [authStatusLoaded, setAuthStatusLoaded] = useState<boolean>(false);
  const [ownerAccess, setOwnerAccess] = useState<OwnerAccess | null>(() => {
    try {
      const saved = localStorage.getItem(OWNER_ACCESS_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as Partial<OwnerAccess>;
        if (parsed && typeof parsed.pin === 'string' && parsed.pin.trim()) {
          return {
            name: typeof parsed.name === 'string' && parsed.name.trim() ? parsed.name.trim() : 'Admin STE BELHAJ SUD',
            email: typeof parsed.email === 'string' && parsed.email.trim() ? parsed.email.trim() : ADMIN_EMAIL,
            pin: parsed.pin.trim(),
            phone: typeof parsed.phone === 'string' ? parsed.phone.trim() : '05 28 26 79 86',
            roleLabel: typeof parsed.roleLabel === 'string' && parsed.roleLabel.trim() ? parsed.roleLabel.trim() : 'Propriétaire',
          };
        }
      }
    } catch {
      // ignore storage errors
    }
    return null;
  });
  const [employeeCodes, setEmployeeCodes] = useState<EmployeeAccess[]>(() => {
    try {
      const saved = localStorage.getItem(EMPLOYEE_CODES_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed as EmployeeAccess[];
      }
    } catch {
      // ignore storage errors
    }
    return [];
  });
  const [nextEmployeeCode, setNextEmployeeCode] = useState<string>('EMP-001');

  const authTokenRef = useRef<string | null>(null);
  const sessionUserRef = useRef<UserAccount | null>(null);
  const serverVersionRef = useRef<number>(0);
  const lastSyncedJsonRef = useRef<Record<string, string>>({});
  const isHydratingRef = useRef<boolean>(false);
  const pushInFlightRef = useRef<boolean>(false);
  const firebaseSigningInRef = useRef<boolean>(false);

  authTokenRef.current = authToken;
  sessionUserRef.current = sessionUser;
  const [activePage, setActivePageRaw] = useState<PageId>('dashboard');
  const [focusTarget, setFocusTargetRaw] = useState<FocusTarget | null>(null);
  const [toast, setToast] = useState<{ message: string; type: 'info' | 'success' | 'error' } | null>(null);
  const [printDoc, setPrintDoc] = useState<BusinessDocument | null>(null);
  const [hideNumbers, setHideNumbers] = useState<boolean>(() => {
    try {
      return localStorage.getItem('hideNumbers') === 'true';
    } catch {
      return false;
    }
  });

  const toggleHideNumbers = useCallback(() => {
    setHideNumbers((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('hideNumbers', String(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  }, []);

  const setFocusTarget = useCallback((target: { page: PageId; id?: string; query?: string } | null) => {
    setFocusTargetRaw(target ? { ...target, nonce: Date.now() } : null);
  }, []);

  const clearFocusTarget = useCallback(() => {
    setFocusTargetRaw(null);
  }, []);

  const [rolesStore, setRolesStore] = useState<StoredRolesState>(() => loadRolesStore());

  useEffect(() => {
    const onRolesUpdated = (e: Event) => {
      const detail = (e as CustomEvent<StoredRolesState>).detail;
      if (detail && Array.isArray(detail.roles)) {
        setRolesStore(detail);
      } else {
        setRolesStore(loadRolesStore());
      }
    };
    const onStorage = (e: StorageEvent) => {
      if (e.key === ROLES_STORAGE_KEY) {
        setRolesStore(loadRolesStore());
      }
    };
    window.addEventListener(ROLES_UPDATED_EVENT, onRolesUpdated);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(ROLES_UPDATED_EVENT, onRolesUpdated);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  const language: Language = normalizeLanguage(state.settings.language);
  const currentUser = sessionUser || (currentUserId ? state.users.find((u) => u.id === currentUserId) || null : null);
  const activeRoleDef = currentUser ? resolveRoleForUser(currentUser, rolesStore) : null;
  const activeRoleName = currentUser
    ? currentUser.role === 'owner'
      ? 'Admin'
      : currentUser.employeeCode
        ? `${getRoleDisplayName(currentUser, rolesStore, language)} (${currentUser.employeeCode})`
        : getRoleDisplayName(currentUser, rolesStore, language)
    : '';
  const taskPermissions = normalizeTaskPermissions(state.taskPermissions);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore quota errors
    }
  }, [state]);

  useEffect(() => {
    if (!ownerAccess) return;
    try {
      localStorage.setItem(OWNER_ACCESS_STORAGE_KEY, JSON.stringify(ownerAccess));
    } catch {
      // Ignore quota errors
    }
  }, [ownerAccess]);

  useEffect(() => {
    try {
      localStorage.setItem(EMPLOYEE_CODES_STORAGE_KEY, JSON.stringify(employeeCodes));
    } catch {
      // Ignore quota errors
    }
  }, [employeeCodes]);

  // Keep dark mode synced cleanly with Tailwind v4 @custom-variant dark and localStorage
  useEffect(() => {
    const html = document.documentElement;
    if (state.settings.darkMode) {
      html.classList.add('dark');
    } else {
      html.classList.remove('dark');
    }
    try {
      localStorage.setItem('motorxia_erp_dark_mode', state.settings.darkMode ? 'true' : 'false');
    } catch {
      // Ignore storage errors
    }
  }, [state.settings.darkMode]);

  // Keep document direction and lang synced across RTL (Darija, Arabic) and LTR languages
  useEffect(() => {
    document.documentElement.dir = isRtlLanguage(language) ? 'rtl' : 'ltr';
    document.documentElement.lang = language;
    saveLanguage(language);
  }, [language]);

  const toastTimerRef = useRef<number | null>(null);
  const showToast = useCallback((message: string, type: 'info' | 'success' | 'error' = 'info', durationMs = 3200) => {
    setToast({ message, type });
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToast((prev) => (prev?.message === message ? null : prev));
      toastTimerRef.current = null;
    }, durationMs);
  }, []);

  const t = (fr: string, ar: string, en?: string) => tr(language, fr, ar, en ?? fr);

  // Auto-sync incoming Site 1 orders from localStorage['s2_commandes'] every 5s & across tabs
  const languageForSyncRef = useRef<Language>(language);
  languageForSyncRef.current = language;
  const ordersForSyncRef = useRef(state.orders);
  ordersForSyncRef.current = state.orders;
  useEffect(() => {
    const chargerCommandesS2 = () => {
      const ts = nowTimestamp();
      const added = pullNewSite1Orders(ordersForSyncRef.current, ts);
      if (added.length === 0) return;

      const incomingNotifs = buildIncomingOrderNotifications(added, ts);
      const addedIds = new Set(added.map((o) => o.id));
      const notifIds = new Set(incomingNotifs.map((n) => n.id));
      setState((prev) => ({
        ...prev,
        orders: [...added, ...prev.orders.filter((o) => !addedIds.has(o.id))],
        notifications: [...incomingNotifs, ...prev.notifications.filter((n) => !notifIds.has(n.id))],
      }));
      showToast(
        tr(
          languageForSyncRef.current,
          `📥 ${added.length} nouvelle(s) commande(s) reçue(s) depuis Site 1`,
          `📥 وصلات ${added.length} كوموند جديدة من الموقع 1`,
          `📥 ${added.length} new order(s) received from Site 1`
        ),
        'success',
        4000
      );
    };

    const handleStorage = (e: StorageEvent) => {
      if (e.key === S2_COMMANDES_KEY || e.key === null) {
        chargerCommandesS2();
      }
    };

    chargerCommandesS2();
    const intervalId = window.setInterval(chargerCommandesS2, S2_SYNC_INTERVAL_MS);
    window.addEventListener('storage', handleStorage);
    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener('storage', handleStorage);
    };
  }, [showToast]);

  // Global History API navigation + double-back-to-exit refs
  const activePageRef = useRef<PageId>(activePage);
  const currentUserRef = useRef<UserAccount | null>(currentUser);
  const taskPermissionsRef = useRef<TaskPermissionsMap>(taskPermissions);
  const languageRef = useRef<Language>(language);
  const depthRef = useRef<number>(1);
  const lastBackPressRef = useRef<number>(0);
  const exitTimerRef = useRef<number | null>(null);
  const allowExitRef = useRef<boolean>(false);
  const backInterceptorsRef = useRef<Array<() => boolean>>([]);

  activePageRef.current = activePage;
  currentUserRef.current = currentUser;
  taskPermissionsRef.current = taskPermissions;
  languageRef.current = language;

  const registerBackInterceptor = useCallback((fn: () => boolean) => {
    backInterceptorsRef.current.push(fn);
    return () => {
      backInterceptorsRef.current = backInterceptorsRef.current.filter((item) => item !== fn);
    };
  }, []);

  const resetExitAttempt = useCallback(() => {
    lastBackPressRef.current = 0;
    if (exitTimerRef.current !== null) {
      window.clearTimeout(exitTimerRef.current);
      exitTimerRef.current = null;
    }
  }, []);

  // Initialize root sentinel + initial page entry once (no duplicate entries in StrictMode)
  useEffect(() => {
    if (typeof window === 'undefined' || !window.history) return;
    const initialState = window.history.state as { __sbsNav?: boolean; depth?: number; page?: PageId } | null;
    if (!initialState?.__sbsNav) {
      window.history.replaceState(
        { __sbsNav: true, isSentinel: true, page: activePageRef.current, depth: 0 },
        ''
      );
      window.history.pushState(
        { __sbsNav: true, isSentinel: false, page: activePageRef.current, depth: 1 },
        ''
      );
      depthRef.current = 1;
    } else if (typeof initialState.depth === 'number') {
      depthRef.current = Math.max(1, initialState.depth);
      if (initialState.page) {
        setActivePageRaw(initialState.page);
      }
    }

    const EXIT_WINDOW_MS = 2000;

    const handlePopState = (event: PopStateEvent) => {
      if (allowExitRef.current) return;

      const nextState = event.state as { __sbsNav?: boolean; isSentinel?: boolean; page?: PageId; depth?: number } | null;

      // 1) Let any open overlay (sidebar drawer, profile modal, print modal) consume back first
      for (let i = backInterceptorsRef.current.length - 1; i >= 0; i -= 1) {
        const consumed = backInterceptorsRef.current[i]();
        if (consumed) {
          resetExitAttempt();
          window.history.pushState(
            { __sbsNav: true, isSentinel: false, page: activePageRef.current, depth: Math.max(1, depthRef.current) },
            ''
          );
          return;
        }
      }

      // 2) Normal in-app back/forward navigation between pages
      if (nextState?.__sbsNav && !nextState.isSentinel && nextState.page) {
        const user = currentUserRef.current;
        if (user && canUserAccessPage(user, nextState.page, taskPermissionsRef.current)) {
          resetExitAttempt();
          depthRef.current = Math.max(1, nextState.depth ?? 1);
          setActivePageRaw(nextState.page);
          window.scrollTo({ top: 0, behavior: 'smooth' });
          return;
        }
      }

      // 3) Reached the root sentinel — if logged in on a non-home page, return home first
      const user = currentUserRef.current;
      if (user) {
        const home = defaultLandingPage(user.role, taskPermissionsRef.current, user);
        if (activePageRef.current !== home) {
          resetExitAttempt();
          depthRef.current = 1;
          setActivePageRaw(home);
          window.history.pushState(
            { __sbsNav: true, isSentinel: false, page: home, depth: 1 },
            ''
          );
          window.scrollTo({ top: 0, behavior: 'smooth' });
          return;
        }
      }

      // 4) Already at root/home (or LoginScreen): double-back within 2 seconds to exit
      const now = Date.now();
      if (lastBackPressRef.current > 0 && now - lastBackPressRef.current <= EXIT_WINDOW_MS) {
        resetExitAttempt();
        allowExitRef.current = true;
        if (nextState?.isSentinel || !nextState?.__sbsNav) {
          window.history.back();
        }
        return;
      }

      // First back click: stay inside the app and prompt user
      lastBackPressRef.current = now;
      depthRef.current = 1;
      window.history.pushState(
        { __sbsNav: true, isSentinel: false, page: activePageRef.current, depth: 1 },
        ''
      );
      showToast(
        tr(
          languageRef.current,
          'Cliquez à nouveau sur Retour pour quitter ↩️',
          'كليكي على رجوع عاود باش تخرج ↩️',
          'Press Back again to exit ↩️'
        ),
        'info',
        EXIT_WINDOW_MS
      );
      if (exitTimerRef.current !== null) {
        window.clearTimeout(exitTimerRef.current);
      }
      exitTimerRef.current = window.setTimeout(() => {
        lastBackPressRef.current = 0;
        exitTimerRef.current = null;
      }, EXIT_WINDOW_MS);
    };

    const handleBackspaceNav = (event: KeyboardEvent) => {
      if (event.key !== 'Backspace' || event.ctrlKey || event.metaKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      if (target) {
        const tag = target.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable) {
          return;
        }
        if (target.closest('input, textarea, select, [contenteditable="true"], [contenteditable=""]')) {
          return;
        }
      }
      event.preventDefault();
      window.history.back();
    };

    window.addEventListener('popstate', handlePopState);
    window.addEventListener('keydown', handleBackspaceNav);
    return () => {
      window.removeEventListener('popstate', handlePopState);
      window.removeEventListener('keydown', handleBackspaceNav);
      if (exitTimerRef.current !== null) {
        window.clearTimeout(exitTimerRef.current);
        exitTimerRef.current = null;
      }
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
        toastTimerRef.current = null;
      }
    };
  }, [resetExitAttempt, showToast]);

  const setActivePage = (page: PageId) => {
    if (currentUser && !canUserAccessPage(currentUser, page, taskPermissions, rolesStore)) {
      showToast(
        tr(language, 'Accès refusé — permission non accordée', 'تم رفض الوصول — الصلاحية غير ممنوحة', 'Access denied — permission not granted'),
        'error'
      );
      return;
    }
    if (page === activePageRef.current) return;
    resetExitAttempt();
    setActivePageRaw(page);
    if (typeof window !== 'undefined' && window.history) {
      const nextDepth = Math.max(1, depthRef.current) + 1;
      depthRef.current = nextDepth;
      window.history.pushState(
        { __sbsNav: true, isSentinel: false, page, depth: nextDepth },
        ''
      );
    }
  };

  const applyServerState = useCallback(
    (incoming: Record<string, unknown> | undefined, nextVersion: number) => {
      if (!incoming || typeof incoming !== 'object') return;
      serverVersionRef.current = nextVersion;
      isHydratingRef.current = true;
      setState((prev) => {
        const next: AppState = { ...prev };
        for (const key of SYNC_KEYS) {
          if (key in incoming && incoming[key] !== undefined) {
            if (key === 'settings') {
              const incomingSettings = incoming.settings as Partial<AppState['settings']>;
              next.settings = {
                ...prev.settings,
                ...incomingSettings,
                language: prev.settings.language,
              };
            } else if (key === 'taskPermissions') {
              next.taskPermissions = normalizeTaskPermissions(
                incoming.taskPermissions as Partial<TaskPermissionsMap>
              );
            } else if (Array.isArray(incoming[key])) {
              (next as unknown as Record<string, unknown>)[key] = incoming[key];
            }
          }
        }
        // Never resurrect demo products if missing
        if (!Array.isArray(next.products)) {
          next.products = INITIAL_PRODUCTS;
        }
        const snapshot: Record<string, string> = {};
        for (const key of SYNC_KEYS) {
          try {
            snapshot[key] = JSON.stringify(next[key]);
          } catch {
            snapshot[key] = '';
          }
        }
        lastSyncedJsonRef.current = snapshot;
        return next;
      });
      window.setTimeout(() => {
        isHydratingRef.current = false;
      }, 60);
    },
    []
  );

  const clearSessionState = useCallback(() => {
    setAuthToken(null);
    authTokenRef.current = null;
    setSessionUser(null);
    sessionUserRef.current = null;
    setCurrentUserId(null);
    setOwnerAccess(null);
    setEmployeeCodes([]);
    setFocusTargetRaw(null);
    setPrintDoc(null);
    serverVersionRef.current = 0;
    lastSyncedJsonRef.current = {};
    if (typeof window !== 'undefined' && window.history) {
      depthRef.current = 1;
      window.history.replaceState(
        { __sbsNav: true, isSentinel: false, page: 'dashboard', depth: 1 },
        ''
      );
    }
  }, []);

  // Load initial auth status silently (skipped cleanly on static hosts like Vercel)
  useEffect(() => {
    let active = true;
    fetch('/api/auth/status')
      .then((r) => {
        if (!r.ok || !(r.headers.get('content-type') || '').includes('application/json')) {
          return null;
        }
        return r.json();
      })
      .then((data: { adminEmail?: string; adminSetupRequired?: boolean; envPasswordConfigured?: boolean } | null) => {
        if (!active || !data) return;
        if (typeof data.adminEmail === 'string' && data.adminEmail.trim()) {
          setAdminEmail(data.adminEmail.trim());
        }
        setAdminSetupRequired(Boolean(data.adminSetupRequired));
        setEnvPasswordConfigured(Boolean(data.envPasswordConfigured));
      })
      .catch(() => {
        // Ignore network error on static hosting (Vercel)
      })
      .finally(() => {
        if (active) setAuthStatusLoaded(true);
      });
    return () => {
      active = false;
    };
  }, []);

  // Push local state mutations to the shared server store so Admin & Employees share 1 single stock
  useEffect(() => {
    const token = authTokenRef.current;
    const user = sessionUserRef.current;
    if (!token || !user || isHydratingRef.current) return;

    const patch: Record<string, unknown> = {};
    const pendingSnapshot: Record<string, string> = {};
    const isAdminUser = user.role === 'owner';

    for (const key of SYNC_KEYS) {
      if (!isAdminUser && !EMPLOYEE_SYNC_KEYS.has(key)) continue;
      let serialized = '';
      try {
        serialized = JSON.stringify(state[key]);
      } catch {
        continue;
      }
      if (lastSyncedJsonRef.current[key] !== undefined && lastSyncedJsonRef.current[key] !== serialized) {
        patch[key] = state[key];
        pendingSnapshot[key] = serialized;
      }
    }

    if (Object.keys(patch).length === 0) return;

    // Immediately record serialized snapshot so rapid updates don't duplicate
    lastSyncedJsonRef.current = { ...lastSyncedJsonRef.current, ...pendingSnapshot };
    pushInFlightRef.current = true;

    const timer = window.setTimeout(() => {
      fetch('/api/sync/patch', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ patch }),
      })
        .then(async (res) => {
          if (res.status === 401) {
            clearSessionState();
            showToast(
              tr(
                languageRef.current,
                'Votre session a expiré ou votre code employé a été supprimé.',
                'انتهت جلستك أو تم حذف رمزك من طرف الإدارة.',
                'Session expired or employee code revoked.'
              ),
              'error',
              4500
            );
            return;
          }
          const data = (await res.json()) as { version?: number };
          if (typeof data.version === 'number') {
            serverVersionRef.current = Math.max(serverVersionRef.current, data.version);
          }
        })
        .catch(() => {
          // Offline transient failure; next poll or mutation will sync
        })
        .finally(() => {
          pushInFlightRef.current = false;
        });
    }, 180);

    return () => {
      window.clearTimeout(timer);
    };
  }, [state, clearSessionState, showToast]);

  // Poll server every 2s (and on tab focus) for real-time shared stock sync between Admin and Employees
  useEffect(() => {
    if (!authToken) return;
    let cancelled = false;

    const poll = () => {
      if (cancelled || pushInFlightRef.current || isHydratingRef.current) return;
      fetch(`/api/sync/state?sinceVersion=${serverVersionRef.current}`, {
        headers: { Authorization: `Bearer ${authToken}` },
      })
        .then(async (res) => {
          if (cancelled) return;
          if (res.status === 401) {
            clearSessionState();
            showToast(
              tr(
                languageRef.current,
                'Votre code employé a été supprimé par l’Admin.',
                'تم حذف رمزك من طرف الإدارة.',
                'Your employee code was removed by Admin.'
              ),
              'error',
              5000
            );
            return;
          }
          if (!res.ok) return;
          const data = (await res.json()) as {
            unchanged?: boolean;
            version?: number;
            state?: Record<string, unknown>;
            ownerAccess?: OwnerAccess;
            employees?: EmployeeAccess[];
            nextCode?: string;
          };
          if (cancelled || data.unchanged || pushInFlightRef.current) return;
          if (typeof data.version === 'number' && data.state) {
            applyServerState(data.state, data.version);
          }
          if (data.ownerAccess && typeof data.ownerAccess === 'object') {
            setOwnerAccess(data.ownerAccess);
          }
          if (Array.isArray(data.employees)) {
            setEmployeeCodes(data.employees);
          }
          if (typeof data.nextCode === 'string') {
            setNextEmployeeCode(data.nextCode);
          }
        })
        .catch(() => {
          // Ignore transient polling error
        });
    };

    const intervalId = window.setInterval(poll, 2000);
    const onFocus = () => poll();
    window.addEventListener('focus', onFocus);
    return () => {
      cancelled = true;
      window.clearInterval(intervalId);
      window.removeEventListener('focus', onFocus);
    };
  }, [authToken, applyServerState, clearSessionState, showToast]);

  const finishAuthenticatedSession = (data: {
    token: string;
    user: ServerSessionUser;
    version: number;
    state: Record<string, unknown>;
    ownerAccess?: OwnerAccess;
    employees?: EmployeeAccess[];
    nextCode?: string;
  }) => {
    const latestRoles = loadRolesStore();
    const account = buildUserAccountFromSession(data.user, taskPermissions);
    const landing = defaultLandingPage(account.role, taskPermissions, account, latestRoles);
    resetExitAttempt();
    allowExitRef.current = false;
    authTokenRef.current = data.token;
    sessionUserRef.current = account;
    setAuthToken(data.token);
    setSessionUser(account);
    setCurrentUserId(account.id);
    if (data.ownerAccess && typeof data.ownerAccess === 'object') {
      setOwnerAccess(data.ownerAccess);
    }
    if (Array.isArray(data.employees)) {
      setEmployeeCodes(data.employees);
    }
    if (typeof data.nextCode === 'string') {
      setNextEmployeeCode(data.nextCode);
    }
    applyServerState(data.state, data.version);
    setActivePageRaw(landing);
    if (typeof window !== 'undefined' && window.history) {
      depthRef.current = 1;
      window.history.replaceState(
        { __sbsNav: true, isSentinel: false, page: landing, depth: 1 },
        ''
      );
    }
    showToast(
      tr(
        language,
        `Bienvenue ${account.name}`,
        `مرحبًا ${account.name}`,
        `Welcome ${account.name}`
      ),
      'success'
    );
  };

  const fetchJsonWithRetry = async (
    url: string,
    init: RequestInit
  ): Promise<{ res: Response; data: Record<string, any> }> => {
    let lastError: unknown = null;
    for (let attempt = 0; attempt < 2; attempt += 1) {
      try {
        const res = await fetch(url, init);
        const contentType = res.headers.get('content-type') || '';
        if (contentType.includes('application/json')) {
          const data = (await res.json()) as Record<string, any>;
          return { res, data };
        }
        if (attempt === 0 && (res.status === 502 || res.status === 503 || res.status === 504)) {
          await new Promise((r) => setTimeout(r, 400));
          continue;
        }
        return {
          res,
          data: { error: 'Réponse temporairement indisponible. Réessayez dans un instant.' },
        };
      } catch (err) {
        lastError = err;
        if (attempt === 0) {
          await new Promise((r) => setTimeout(r, 400));
          continue;
        }
      }
    }
    throw lastError || new Error('network_error');
  };

  const setupAdmin = async (
    email: string,
    password: string,
    confirmPassword: string
  ): Promise<{ ok: boolean; error?: string }> => {
    try {
      const { res, data } = await fetchJsonWithRetry('/api/auth/admin/setup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password, confirmPassword }),
      });
      if (!res.ok) {
        return { ok: false, error: data.error || 'Erreur lors de la configuration Admin.' };
      }
      setAdminSetupRequired(false);
      finishAuthenticatedSession(data as any);
      return { ok: true };
    } catch {
      return { ok: false, error: 'Connexion au service local interrompue. Vérifiez que l’application est active puis réessayez.' };
    }
  };

  const finishFirebaseClientSession = useCallback(
    (fbUser: FirebaseUser, showWelcomeToast = true) => {
      const fbEmail = typeof fbUser.email === 'string' ? fbUser.email.trim() : '';
      const fbPhone = typeof fbUser.phoneNumber === 'string' ? fbUser.phoneNumber.trim() : '';
      const displayName =
        (typeof fbUser.displayName === 'string' && fbUser.displayName.trim()) ||
        (fbEmail ? 'Admin STE BELHAJ SUD' : fbPhone || 'Admin STE BELHAJ SUD');
      const account: UserAccount = {
        id: fbUser.uid || 'u-owner',
        name: displayName,
        role: 'owner',
        roleLabel: 'Admin',
        pin: '1111',
        phone: fbPhone || '05 28 26 79 86',
        email: fbEmail || undefined,
        city: 'Agadir',
        blocked: false,
        fingerprintEnabled: false,
        lastLogin: nowTimestamp(),
        permissions: getLegacyMatrixForRole('owner', taskPermissionsRef.current),
      };
      const latestRoles = loadRolesStore();
      const landing = defaultLandingPage(account.role, taskPermissionsRef.current, account, latestRoles);
      resetExitAttempt();
      allowExitRef.current = false;
      authTokenRef.current = null;
      sessionUserRef.current = account;
      setAuthToken(null);
      setSessionUser(account);
      setCurrentUserId(account.id);
      if (fbEmail) {
        setAdminEmail(fbEmail);
      }
      setActivePageRaw(landing);
      if (typeof window !== 'undefined' && window.history) {
        depthRef.current = 1;
        window.history.replaceState(
          { __sbsNav: true, isSentinel: false, page: landing, depth: 1 },
          ''
        );
      }
      if (showWelcomeToast) {
        showToast(
          tr(
            languageRef.current,
            `Bienvenue ${account.name}`,
            `مرحبًا ${account.name}`,
            `Welcome ${account.name}`
          ),
          'success'
        );
      }
    },
    [resetExitAttempt, showToast]
  );

  // Restore Firebase Auth client session & load Firestore roles/users across refreshes
  useEffect(() => {
    testFirestoreConnection().catch(() => {});
    const unsubscribe = onAuthStateChanged(auth, (fbUser) => {
      if (fbUser && !firebaseSigningInRef.current && !sessionUserRef.current && !authTokenRef.current) {
        finishFirebaseClientSession(fbUser, false);
      }
      if (fbUser) {
        loadOwnerAccessFromFirestore()
          .then((remoteOwner) => {
            if (!remoteOwner) return;
            setOwnerAccess(remoteOwner);
            if (remoteOwner.email) setAdminEmail(remoteOwner.email);
          })
          .catch(() => {
            // Keep localStorage copy if Firestore is unavailable
          });
        loadRolesFromFirestore()
          .then((remoteRoles) => {
            if (!Array.isArray(remoteRoles) || remoteRoles.length === 0) return;
            const current = loadRolesStore();
            let changed = false;
            const nextRoles = current.roles.map((role) => {
              const matched = remoteRoles.find(
                (rr) => (role.isOwner && rr.isOwner) || rr.roleId === role.id
              );
              const nextEmail = matched?.email ? matched.email.trim().toLowerCase() : role.email;
              if (
                matched &&
                (role.pin !== matched.pin || role.name !== matched.name || nextEmail !== role.email)
              ) {
                changed = true;
                return {
                  ...role,
                  pin: matched.pin,
                  email: nextEmail,
                  name: matched.name || role.name,
                  description: matched.description || role.description,
                };
              }
              return role;
            });
            const nextPerms = { ...current.permissions };
            for (const rr of remoteRoles) {
              if (rr.isOwner) continue;
              if (!nextRoles.some((role) => role.id === rr.roleId)) {
                changed = true;
                nextRoles.push({
                  id: rr.roleId,
                  name: rr.name || rr.roleId,
                  email: rr.email ? rr.email.trim().toLowerCase() : undefined,
                  pin: rr.pin,
                  description: rr.description || 'Rôle personnalisé.',
                  mappedUserRole: 'worker',
                  isSystem: false,
                  isOwner: false,
                });
                if (!nextPerms[rr.roleId]) {
                  nextPerms[rr.roleId] = buildEmptyModuleMap();
                }
              }
            }
            if (changed) {
              const updated = { ...current, roles: nextRoles, permissions: nextPerms };
              setRolesStore(updated);
              saveRolesStore(updated);
            }
          })
          .catch(() => {
            // Keep localStorage copy if Firestore is unavailable
          });
      }
    });
    return () => unsubscribe();
  }, [finishFirebaseClientSession]);

  const loginWithFirebaseUser = (fbUser: FirebaseUser): { ok: boolean; error?: string } => {
    if (!fbUser) {
      return { ok: false, error: 'Session Firebase introuvable.' };
    }
    finishFirebaseClientSession(fbUser, true);
    return { ok: true };
  };

  const loginAsAdmin = async (
    email: string,
    password: string
  ): Promise<{ ok: boolean; error?: string }> => {
    const cleanEmail = email.trim().toLowerCase();
    firebaseSigningInRef.current = true;
    try {
      const cred = await signInWithEmailAndPassword(auth, cleanEmail, password);
      finishFirebaseClientSession(cred.user, true);
      return { ok: true };
    } catch (err: any) {
      const code = typeof err?.code === 'string' ? err.code : '';
      if (code === 'auth/invalid-email') {
        return { ok: false, error: 'Email incorrect' };
      }
      if (code === 'auth/wrong-password') {
        return { ok: false, error: 'Code incorrect' };
      }
      if (code === 'auth/invalid-credential') {
        return { ok: false, error: 'Email ou mot de passe incorrect' };
      }
      if (code === 'auth/user-not-found') {
        return { ok: false, error: 'Aucun compte trouvé avec cet email' };
      }
      if (code === 'auth/user-disabled') {
        return { ok: false, error: 'Ce compte est désactivé.' };
      }
      if (code === 'auth/too-many-requests') {
        return { ok: false, error: 'Trop de tentatives. Patientez quelques minutes.' };
      }
      if (code === 'auth/operation-not-allowed' || code === 'auth/configuration-not-found') {
        return {
          ok: false,
          error:
            'Activez « Email/Password » dans la console Firebase (Authentication → Sign-in method).',
        };
      }
      if (code === 'auth/unauthorized-domain') {
        return {
          ok: false,
          error:
            'Ajoutez le domaine du site dans Firebase Console (Authentication → Settings → Authorized domains).',
        };
      }
      if (code === 'auth/network-request-failed') {
        return { ok: false, error: 'Erreur réseau. Vérifiez votre connexion internet.' };
      }
      return { ok: false, error: 'Email ou mot de passe incorrect' };
    } finally {
      firebaseSigningInRef.current = false;
    }
  };

  const loginAsEmployee = async (
    email: string,
    code: string
  ): Promise<{ ok: boolean; error?: string }> => {
    const cleanEmail = email.trim().toLowerCase();
    const cleanCode = code.trim().toLowerCase();

    if (!cleanEmail) {
      return { ok: false, error: 'Veuillez entrer votre Email.' };
    }
    if (!cleanCode) {
      return { ok: false, error: 'Veuillez entrer votre Code PIN.' };
    }

    const latestRoles = loadRolesStore();
    const enterClientEmployee = (account: UserAccount) => {
      const landing = defaultLandingPage(account.role, taskPermissionsRef.current, account, latestRoles);
      resetExitAttempt();
      allowExitRef.current = false;
      authTokenRef.current = null;
      sessionUserRef.current = account;
      setAuthToken(null);
      setSessionUser(account);
      setCurrentUserId(account.id);
      setActivePageRaw(landing);
      if (typeof window !== 'undefined' && window.history) {
        depthRef.current = 1;
        window.history.replaceState(
          { __sbsNav: true, isSentinel: false, page: landing, depth: 1 },
          ''
        );
      }
      showToast(
        tr(
          languageRef.current,
          `Bienvenue ${account.name}`,
          `مرحبًا ${account.name}`,
          `Welcome ${account.name}`
        ),
        'success'
      );
    };

    // 1. Check employeeCodes list created/edited in Rôles & Permissions (works on Vercel without backend)
    const empByEmail = employeeCodes.find(
      (emp) => typeof emp.email === 'string' && emp.email.trim().toLowerCase() === cleanEmail
    );
    const empByCode = employeeCodes.find(
      (emp) => emp.code.trim().toLowerCase() === cleanCode
    );
    if (empByEmail && empByEmail.code.trim().toLowerCase() === cleanCode) {
      enterClientEmployee({
        id: `emp-${empByEmail.id}`,
        name: empByEmail.name,
        role: empByEmail.role,
        roleLabel: `Employé (${empByEmail.code})`,
        pin: empByEmail.code,
        phone: empByEmail.phone || '',
        email: empByEmail.email,
        city: 'Agadir',
        blocked: false,
        fingerprintEnabled: false,
        lastLogin: nowTimestamp(),
        permissions: getLegacyMatrixForRole(empByEmail.role, taskPermissionsRef.current),
        employeeCode: empByEmail.code,
      });
      return { ok: true };
    }

    // 2. Check rolesStore roles (non-owner) matching email + PIN
    const roleByEmail = latestRoles.roles.find(
      (r) => !r.isOwner && typeof r.email === 'string' && r.email.trim().toLowerCase() === cleanEmail
    );
    const roleByCode = latestRoles.roles.find(
      (r) => !r.isOwner && r.pin.trim().toLowerCase() === cleanCode
    );
    if (roleByEmail && roleByEmail.pin.trim().toLowerCase() === cleanCode) {
      const mappedRole: UserRole =
        roleByEmail.mappedUserRole && roleByEmail.mappedUserRole !== 'owner'
          ? roleByEmail.mappedUserRole
          : 'worker';
      enterClientEmployee({
        id: `u-role-${roleByEmail.id}`,
        name: roleByEmail.name,
        role: mappedRole,
        roleLabel: roleByEmail.name,
        pin: roleByEmail.pin,
        phone: '',
        email: roleByEmail.email,
        city: 'Agadir',
        blocked: false,
        fingerprintEnabled: false,
        lastLogin: nowTimestamp(),
        permissions: getLegacyMatrixForRole(mappedRole, taskPermissionsRef.current),
        employeeCode: roleByEmail.pin,
      });
      return { ok: true };
    }

    // 3. Check state.users (non-owner, non-blocked) matching email + PIN
    const userByEmail = state.users.find(
      (u) => u.role !== 'owner' && !u.blocked && typeof u.email === 'string' && u.email.trim().toLowerCase() === cleanEmail
    );
    const userByCode = state.users.find(
      (u) => u.role !== 'owner' && !u.blocked && u.pin.trim().toLowerCase() === cleanCode
    );
    if (userByEmail && userByEmail.pin.trim().toLowerCase() === cleanCode) {
      enterClientEmployee({
        ...userByEmail,
        lastLogin: nowTimestamp(),
        employeeCode: userByEmail.employeeCode || userByEmail.pin,
      });
      return { ok: true };
    }

    if (empByEmail || roleByEmail || userByEmail) {
      return { ok: false, error: 'Code PIN incorrect' };
    }
    if (empByCode || roleByCode || userByCode) {
      return { ok: false, error: 'Email incorrect' };
    }

    // 4. Optional backend fallback (only when server returns JSON)
    try {
      const res = await fetch('/api/auth/employee/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: cleanEmail, code: cleanCode }),
      });
      if ((res.headers.get('content-type') || '').includes('application/json')) {
        const data = (await res.json()) as Record<string, any>;
        if (res.ok) {
          finishAuthenticatedSession(data as any);
          return { ok: true };
        }
        return { ok: false, error: data.error || 'Email ou Code PIN incorrect.' };
      }
    } catch {
      // Static host (Vercel) — ignore network error
    }

    return { ok: false, error: 'Email ou Code PIN incorrect.' };
  };

  const loginAsEmployeeCode = async (
    code: string
  ): Promise<{ ok: boolean; error?: string }> => {
    const cleanCode = code.trim().toLowerCase();
    if (!cleanCode) {
      return { ok: false, error: 'Veuillez entrer votre Code Employé.' };
    }

    const latestRoles = loadRolesStore();
    const enterClientEmployee = (account: UserAccount) => {
      const landing = defaultLandingPage(account.role, taskPermissionsRef.current, account, latestRoles);
      resetExitAttempt();
      allowExitRef.current = false;
      authTokenRef.current = null;
      sessionUserRef.current = account;
      setAuthToken(null);
      setSessionUser(account);
      setCurrentUserId(account.id);
      setActivePageRaw(landing);
      if (typeof window !== 'undefined' && window.history) {
        depthRef.current = 1;
        window.history.replaceState(
          { __sbsNav: true, isSentinel: false, page: landing, depth: 1 },
          ''
        );
      }
      showToast(
        tr(
          languageRef.current,
          `Bienvenue ${account.name}`,
          `مرحبًا ${account.name}`,
          `Welcome ${account.name}`
        ),
        'success'
      );
    };

    // 1. Check employeeCodes list created in Roles & Permissions
    const matchedEmp = employeeCodes.find(
      (emp) => emp.code.trim().toLowerCase() === cleanCode
    );
    if (matchedEmp) {
      const account: UserAccount = {
        id: `emp-${matchedEmp.id}`,
        name: matchedEmp.name,
        role: matchedEmp.role,
        roleLabel: `Employé (${matchedEmp.code})`,
        pin: matchedEmp.code,
        phone: matchedEmp.phone || '',
        email: matchedEmp.email,
        city: 'Agadir',
        blocked: false,
        fingerprintEnabled: false,
        lastLogin: nowTimestamp(),
        permissions: getLegacyMatrixForRole(matchedEmp.role, taskPermissionsRef.current),
        employeeCode: matchedEmp.code,
      };
      enterClientEmployee(account);
      return { ok: true };
    }

    // 2. Check configured non-owner roles (e.g. 2222 Secrétaire, 3333 Commercial, 4444 Chauffeur, 5555 Magasinier, 6666 Gardien, or updated PINs)
    const matchedRole = latestRoles.roles.find(
      (r) => !r.isOwner && r.pin.trim().toLowerCase() === cleanCode
    );
    if (matchedRole) {
      const mappedRole: UserRole = matchedRole.mappedUserRole && matchedRole.mappedUserRole !== 'owner'
        ? matchedRole.mappedUserRole
        : 'worker';
      const account: UserAccount = {
        id: `u-role-${matchedRole.id}`,
        name: matchedRole.name,
        role: mappedRole,
        roleLabel: matchedRole.name,
        pin: matchedRole.pin,
        phone: '',
        city: 'Agadir',
        blocked: false,
        fingerprintEnabled: false,
        lastLogin: nowTimestamp(),
        permissions: getLegacyMatrixForRole(mappedRole, taskPermissionsRef.current),
        employeeCode: matchedRole.pin,
      };
      enterClientEmployee(account);
      return { ok: true };
    }

    // 3. Check local users list (non-owner, non-blocked)
    const matchedUser = state.users.find(
      (u) => u.role !== 'owner' && !u.blocked && u.pin.trim().toLowerCase() === cleanCode
    );
    if (matchedUser) {
      enterClientEmployee({
        ...matchedUser,
        lastLogin: nowTimestamp(),
        employeeCode: matchedUser.employeeCode || matchedUser.pin,
      });
      return { ok: true };
    }

    return { ok: false, error: 'Code Employé incorrect' };
  };

  const sendFirebasePasswordReset = async (
    email: string
  ): Promise<{ ok: boolean; error?: string }> => {
    const cleanEmail = email.trim().toLowerCase();
    try {
      await sendPasswordResetEmail(auth, cleanEmail);
      return { ok: true };
    } catch (err: any) {
      const code = typeof err?.code === 'string' ? err.code : '';
      if (code === 'auth/invalid-email') {
        return { ok: false, error: 'Veuillez entrer un Email valide.' };
      }
      if (code === 'auth/too-many-requests') {
        return { ok: false, error: 'Trop de demandes. Patientez quelques minutes.' };
      }
      if (code === 'auth/operation-not-allowed' || code === 'auth/configuration-not-found') {
        return {
          ok: false,
          error:
            'Activez le fournisseur « Email/Password » dans la console Firebase (Authentication → Sign-in method) puis réessayez.',
        };
      }
      return {
        ok: false,
        error: 'Impossible d’envoyer le lien de réinitialisation pour le moment.',
      };
    }
  };

  // Sync rolesStore PINs, emails & owner label without letting unrelated workers hijack custom roles
  useEffect(() => {
    if (!ownerAccess && employeeCodes.length === 0) return;
    let changed = false;
    const nextRoles = rolesStore.roles.map((r) => {
      if (r.isOwner && ownerAccess) {
        const nextName = ownerAccess.roleLabel || r.name;
        const nextEmail = ownerAccess.email ? ownerAccess.email.trim().toLowerCase() : r.email;
        if (r.pin !== ownerAccess.pin || r.name !== nextName || r.email !== nextEmail) {
          changed = true;
          return { ...r, pin: ownerAccess.pin, name: nextName, email: nextEmail };
        }
        return r;
      }
      const matched =
        employeeCodes.find((e) => e.id === `ec-role-${r.id}`) ||
        (r.isSystem ? employeeCodes.find((e) => e.role === r.mappedUserRole) : undefined);
      if (matched) {
        const nextEmail = matched.email ? matched.email.trim().toLowerCase() : r.email;
        if (r.pin !== matched.code || r.email !== nextEmail) {
          changed = true;
          return { ...r, pin: matched.code, email: nextEmail };
        }
      }
      return r;
    });
    if (changed) {
      const updated = { ...rolesStore, roles: nextRoles };
      setRolesStore(updated);
      saveRolesStore(updated);
    }
  }, [ownerAccess, employeeCodes, rolesStore]);

  const updateOwnerAccess = async (payload: {
    name: string;
    email: string;
    pin: string;
    phone?: string;
    roleLabel?: string;
    newPassword?: string;
  }): Promise<{ ok: boolean; ownerAccess?: OwnerAccess; error?: string }> => {
    const token = authTokenRef.current;
    if (!token) {
      const nextOwner: OwnerAccess = {
        name: payload.name.trim() || ownerAccess?.name || 'Admin STE BELHAJ SUD',
        email: (payload.email || ownerAccess?.email || ADMIN_EMAIL).trim().toLowerCase(),
        pin: payload.pin.trim() || ownerAccess?.pin || '1111',
        phone: (payload.phone ?? ownerAccess?.phone ?? '05 28 26 79 86').trim(),
        roleLabel: (payload.roleLabel || ownerAccess?.roleLabel || 'Propriétaire').trim(),
      };
      setOwnerAccess(nextOwner);
      if (nextOwner.email) {
        setAdminEmail(nextOwner.email);
      }
      try {
        localStorage.setItem(OWNER_ACCESS_STORAGE_KEY, JSON.stringify(nextOwner));
      } catch {
        // ignore storage errors
      }
      if (auth.currentUser) {
        try {
          await saveOwnerAccessToFirestore(nextOwner);
        } catch {
          // Local update still succeeds if Firestore write fails temporarily
        }
      }
      showToast(
        payload.newPassword
          ? 'Code Admin enregistré'
          : 'Rôle Propriétaire mis à jour partout',
        'success'
      );
      return { ok: true, ownerAccess: nextOwner };
    }
    try {
      const { res, data } = await fetchJsonWithRetry('/api/owner-access', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        return { ok: false, error: data.error || 'Erreur lors de la mise à jour.' };
      }
      if (data.ownerAccess) {
        setOwnerAccess(data.ownerAccess);
        if (typeof data.ownerAccess.email === 'string' && data.ownerAccess.email.trim()) {
          setAdminEmail(data.ownerAccess.email.trim());
        }
        if (auth.currentUser) {
          saveOwnerAccessToFirestore(data.ownerAccess).catch(() => {});
        }
      }
      if (data.passwordChanged) {
        setEnvPasswordConfigured(false);
      }
      if (Array.isArray(data.employees)) setEmployeeCodes(data.employees);
      if (typeof data.version === 'number') serverVersionRef.current = data.version;
      showToast(
        data.passwordChanged
          ? 'Code Admin enregistré'
          : 'Rôle Propriétaire mis à jour partout',
        'success'
      );
      return { ok: true, ownerAccess: data.ownerAccess };
    } catch {
      return { ok: false, error: 'Connexion au service local interrompue. Réessayez dans un instant.' };
    }
  };

  const createEmployeeAccess = async (payload: {
    id?: string;
    roleId?: string;
    name: string;
    email?: string;
    code?: string;
    phone?: string;
    role: EmployeeAccess['role'];
  }): Promise<{ ok: boolean; employee?: EmployeeAccess; error?: string }> => {
    const token = authTokenRef.current;
    if (!token) {
      const maxSeq = employeeCodes.reduce((max, emp) => {
        const m = /^EMP-(\d+)$/i.exec(emp.code.trim());
        return m ? Math.max(max, Number(m[1])) : max;
      }, 0);
      const nextSeq = maxSeq + 1;
      const generatedCode = payload.code?.trim().toUpperCase() || `EMP-${String(nextSeq).padStart(3, '0')}`;
      if (generatedCode.length < 2 || generatedCode.length > 32) {
        return { ok: false, error: 'Le code doit contenir entre 2 et 32 caractères.' };
      }
      const newEmp: EmployeeAccess = {
        id: payload.id || `ec-local-${Date.now()}`,
        name: payload.name.trim(),
        email: payload.email?.trim().toLowerCase() || undefined,
        code: generatedCode,
        phone: payload.phone?.trim() || undefined,
        role: payload.role,
        createdAt: new Date().toISOString(),
        createdBy: sessionUserRef.current?.name || ownerAccess?.name || 'Admin STE BELHAJ SUD',
      };
      const updated = employeeCodes.some((e) => e.id === newEmp.id)
        ? employeeCodes.map((e) => (e.id === newEmp.id ? newEmp : e))
        : [...employeeCodes, newEmp];
      setEmployeeCodes(updated);
      setNextEmployeeCode(`EMP-${String(nextSeq + 1).padStart(3, '0')}`);
      if (auth.currentUser) {
        try {
          await saveEmployeeRoleToFirestore(newEmp, payload.name.trim(), payload.roleId);
        } catch {
          // Local update still succeeds if Firestore write fails temporarily
        }
      }
      showToast(
        tr(
          language,
          `Code ${newEmp.code} créé pour ${newEmp.name}`,
          `تم إنشاء الرمز ${newEmp.code} للموظف ${newEmp.name}`,
          `Code ${newEmp.code} created for ${newEmp.name}`
        ),
        'success'
      );
      return { ok: true, employee: newEmp };
    }
    try {
      const res = await fetch('/api/employees', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        return { ok: false, error: data.error || 'Erreur création employé.' };
      }
      if (Array.isArray(data.employees)) setEmployeeCodes(data.employees);
      if (typeof data.nextCode === 'string') setNextEmployeeCode(data.nextCode);
      if (typeof data.version === 'number') serverVersionRef.current = Math.max(serverVersionRef.current, data.version);
      if (auth.currentUser && data.employee) {
        saveEmployeeRoleToFirestore(data.employee, payload.name.trim(), payload.roleId).catch(() => {});
      }
      showToast(
        tr(
          language,
          `Code ${data.employee.code} créé pour ${data.employee.name}`,
          `تم إنشاء الرمز ${data.employee.code} للموظف ${data.employee.name}`,
          `Code ${data.employee.code} created for ${data.employee.name}`
        ),
        'success'
      );
      return { ok: true, employee: data.employee };
    } catch {
      return { ok: false, error: 'Impossible de contacter le serveur.' };
    }
  };

  const updateEmployeeAccess = async (
    id: string,
    payload: {
      roleId?: string;
      name: string;
      email?: string;
      code: string;
      phone?: string;
      role?: EmployeeAccess['role'];
    }
  ): Promise<{ ok: boolean; employee?: EmployeeAccess; error?: string }> => {
    const token = authTokenRef.current;
    if (!token) {
      const cleanCode = payload.code.trim().toUpperCase();
      if (cleanCode.length < 2 || cleanCode.length > 32) {
        return { ok: false, error: 'Le code doit contenir entre 2 et 32 caractères.' };
      }
      const existing = employeeCodes.find((e) => e.id === id);
      const updatedEmp: EmployeeAccess = {
        id,
        name: payload.name.trim(),
        email: payload.email?.trim().toLowerCase() || undefined,
        code: cleanCode,
        phone: payload.phone?.trim() || existing?.phone,
        role: payload.role || existing?.role || 'worker',
        createdAt: existing?.createdAt || new Date().toISOString(),
        createdBy: existing?.createdBy || sessionUserRef.current?.name || ownerAccess?.name || 'Admin STE BELHAJ SUD',
      };
      const updatedList = existing
        ? employeeCodes.map((e) => (e.id === id ? updatedEmp : e))
        : [...employeeCodes, updatedEmp];
      setEmployeeCodes(updatedList);
      if (auth.currentUser) {
        try {
          await saveEmployeeRoleToFirestore(updatedEmp, payload.name.trim(), payload.roleId);
        } catch {
          // Local update still succeeds if Firestore write fails temporarily
        }
      }
      showToast(
        tr(
          language,
          `Employé ${updatedEmp.name} mis à jour (${updatedEmp.code})`,
          `تم تحديث بيانات الموظف ${updatedEmp.name} (${updatedEmp.code})`,
          `Employee ${updatedEmp.name} updated (${updatedEmp.code})`
        ),
        'success'
      );
      return { ok: true, employee: updatedEmp };
    }
    try {
      const res = await fetch(`/api/employees/${encodeURIComponent(id)}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        return { ok: false, error: data.error || 'Erreur modification employé.' };
      }
      if (Array.isArray(data.employees)) setEmployeeCodes(data.employees);
      if (typeof data.nextCode === 'string') setNextEmployeeCode(data.nextCode);
      if (typeof data.version === 'number') serverVersionRef.current = Math.max(serverVersionRef.current, data.version);
      if (auth.currentUser && data.employee) {
        saveEmployeeRoleToFirestore(data.employee, payload.name.trim(), payload.roleId).catch(() => {});
      }
      showToast(
        tr(
          language,
          `Employé ${data.employee.name} mis à jour (${data.employee.code})`,
          `تم تحديث بيانات الموظف ${data.employee.name} (${data.employee.code})`,
          `Employee ${data.employee.name} updated (${data.employee.code})`
        ),
        'success'
      );
      return { ok: true, employee: data.employee };
    } catch {
      return { ok: false, error: 'Impossible de contacter le serveur.' };
    }
  };

  const deleteEmployeeAccess = async (id: string): Promise<{ ok: boolean; error?: string }> => {
    const token = authTokenRef.current;
    if (!token) {
      setEmployeeCodes((prev) => prev.filter((e) => e.id !== id));
      if (auth.currentUser) {
        deleteEmployeeRoleFromFirestore(id).catch(() => {});
      }
      showToast(
        tr(
          language,
          'Code employé supprimé — accès révoqué immédiatement',
          'تم حذف رمز الموظف وإلغاء دخوله فورًا',
          'Employee code deleted — access revoked immediately'
        ),
        'success'
      );
      return { ok: true };
    }
    try {
      const res = await fetch(`/api/employees/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (!res.ok) {
        return { ok: false, error: data.error || 'Impossible de supprimer ce code.' };
      }
      if (Array.isArray(data.employees)) setEmployeeCodes(data.employees);
      if (typeof data.nextCode === 'string') setNextEmployeeCode(data.nextCode);
      if (typeof data.version === 'number') serverVersionRef.current = Math.max(serverVersionRef.current, data.version);
      if (auth.currentUser) {
        deleteEmployeeRoleFromFirestore(id).catch(() => {});
      }
      showToast(
        tr(
          language,
          'Code employé supprimé — accès révoqué immédiatement',
          'تم حذف رمز الموظف وإلغاء دخوله فورًا',
          'Employee code deleted — access revoked immediately'
        ),
        'success'
      );
      return { ok: true };
    } catch {
      return { ok: false, error: 'Impossible de contacter le serveur.' };
    }
  };

  const loginWithPin = (_pin: string, _method: 'PIN' | 'Empreinte' = 'PIN') => ({
    ok: false,
    error: tr(
      language,
      'Utilisez le mode ADMIN (email + mot de passe) ou EMPLOYÉ (code EMP-xxx / email).',
      'استعمل وضع الإدارة (البريد + كلمة المرور) أو الموظف (رمز EMP-xxx).',
      'Use ADMIN mode (email + password) or EMPLOYEE mode (EMP-xxx code / email).'
    ),
  });

  const logout = () => {
    const token = authTokenRef.current;
    if (token) {
      fetch('/api/auth/logout', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      }).catch(() => {});
    }
    signOut(auth).catch(() => {});
    resetExitAttempt();
    allowExitRef.current = false;
    clearSessionState();
  };

  const addSecurityLog = (action: string, details: string) => {
    if (!currentUser) return;
    setState((prev) => ({
      ...prev,
      securityLogs: [
        {
          id: `sl-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          timestamp: nowTimestamp(),
          user: buildActorLabel(currentUser),
          role: currentUser.role,
          action,
          details,
        },
        ...prev.securityLogs.slice(0, 149),
      ],
    }));
  };

  const logTaskActivity = (action: string, details: string) => {
    if (!currentUser) return;
    const actor = buildActorLabel(currentUser);
    const shortTime = formatShortTime();
    setState((prev) => ({
      ...prev,
      securityLogs: [
        {
          id: `sl-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          timestamp: nowTimestamp(),
          user: actor,
          role: currentUser.role,
          action,
          details: details.includes('à ') ? details : `${details} à ${shortTime}`,
        },
        ...prev.securityLogs.slice(0, 149),
      ],
    }));
  };

  const toggleTaskPermission = (task: TaskPermissionKey, role: UserRole) => {
    if (currentUser?.role !== 'owner') {
      showToast(
        tr(language, 'Accès refusé - Propriétaire seul', 'تم رفض الوصول - المالك فقط', 'Access denied - Owner only'),
        'error'
      );
      return;
    }
    if (role === 'owner') return;
    const def = getTaskDef(task);
    const roleShort = getRoleShortTitle(role);
    const actor = buildActorLabel(currentUser);
    const shortTime = formatShortTime();
    let added = false;
    setState((prev) => {
      const currentMap = normalizeTaskPermissions(prev.taskPermissions);
      const list = new Set<UserRole>(currentMap[task]);
      if (list.has(role)) {
        list.delete(role);
        added = false;
      } else {
        list.add(role);
        added = true;
      }
      list.add('owner');
      const nextMap: TaskPermissionsMap = {
        ...currentMap,
        [task]: Array.from(list),
      };
      return {
        ...prev,
        taskPermissions: nextMap,
        users: prev.users.map((u) => ({
          ...u,
          permissions: getLegacyMatrixForRole(u.role, nextMap),
        })),
        securityLogs: [
          {
            id: `sl-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
            timestamp: nowTimestamp(),
            user: actor,
            role: currentUser.role,
            action: 'Rôles & Permissions',
            details: added
              ? `${actor} a donné « ${def.label} » à ${roleShort} à ${shortTime}`
              : `${actor} a retiré « ${def.label} » à ${roleShort} à ${shortTime}`,
          },
          ...prev.securityLogs.slice(0, 149),
        ],
      };
    });
    showToast(
      added
        ? t(
            `${roleShort} peut maintenant faire : ${def.label}`,
            `يمكن لـ ${roleShort} الآن تنفيذ: ${def.arLabel}`,
            `${roleShort} can now do: ${def.enLabel}`
          )
        : t(
            `Tâche retirée de ${roleShort} : ${def.label}`,
            `تم سحب المهمة من ${roleShort}: ${def.arLabel}`,
            `Task removed from ${roleShort}: ${def.enLabel}`
          ),
      'info'
    );
  };

  const resetTaskPermissionsToOwnerOnly = () => {
    if (currentUser?.role !== 'owner') {
      showToast(
        tr(language, 'Accès refusé - Propriétaire seul', 'تم رفض الوصول - المالك فقط', 'Access denied - Owner only'),
        'error'
      );
      return;
    }
    const actor = buildActorLabel(currentUser);
    const shortTime = formatShortTime();
    setState((prev) => ({
      ...prev,
      taskPermissions: DEFAULT_TASK_PERMISSIONS,
      users: prev.users.map((u) => ({
        ...u,
        permissions: getLegacyMatrixForRole(u.role, DEFAULT_TASK_PERMISSIONS),
      })),
      securityLogs: [
        {
          id: `sl-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          timestamp: nowTimestamp(),
          user: actor,
          role: currentUser.role,
          action: 'Rôles & Permissions',
          details: `${actor} a réinitialisé toutes les tâches (Gérant seul) à ${shortTime}`,
        },
        ...prev.securityLogs.slice(0, 149),
      ],
    }));
    showToast(
      t(
        'Toutes les tâches sont réservées au Gérant seul',
        'تم قصر جميع المهام على المدير فقط',
        'All tasks reset to Manager only'
      ),
      'success'
    );
  };

  const triggerBackup = (destination: BackupEntry['destination'], trigger: BackupEntry['trigger']) => {
    const ts = nowTimestamp();
    const d = ts.slice(0, 10).split('-').reverse().join('-');
    const timeShort = ts.slice(11, 16);
    const sizeKb = Math.max(120, Math.round(JSON.stringify(state).length / 1024));
    const entry: BackupEntry = {
      id: `bk-${Date.now()}`,
      label: `Backup ${d} (${timeShort})`,
      date: ts,
      destination,
      trigger,
      sizeKb,
    };
    setState((prev) => ({
      ...prev,
      backups: [entry, ...prev.backups].slice(0, 30),
      settings: {
        ...prev.settings,
        lastBackupLabel: `Aujourd'hui ${timeShort}, sauvegardé (${destination})`,
      },
    }));
    const destLabel = translateTerm(destination, language);
    showToast(
      tr(
        language,
        `Sauvegarde enregistrée → ${destLabel}`,
        `تم حفظ النسخة الاحتياطية ← ${destLabel}`,
        `Backup saved → ${destLabel}`
      ),
      'success'
    );
  };

  const exportFullExcel = () => {
    const wb = XLSX.utils.book_new();
    const prodRows = state.products.map((p) => ({
      SKU: p.sku,
      Produit: p.name,
      Taille: p.size,
      Achat_DH: p.purchasePrice,
      Vente_DH: p.salePrice,
      Magasin: p.stockShop,
      Depot: p.stockWarehouse,
      Statut: p.status,
    }));
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(prodRows), 'Produits');

    const salesRows = state.sales.map((s) => ({
      Facture: formatDocNumberDisplay('Facture', s.invoiceNumber, s.date),
      Date: s.date,
      Client: s.clientName,
      Ville: s.city,
      Paiement: s.payment,
      Total_DH: s.total,
      Profit_DH: s.profit,
    }));
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(salesRows), 'Ventes');

    const clientRows = state.clients.map((c) => ({
      Client: c.name,
      Ville: c.city,
      Telephone: c.phone,
      Plafond_DH: c.creditLimit,
      Dette_DH: c.debt,
      Total_Achats_DH: c.totalSpent,
    }));
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(clientRows), 'Clients_Dettes');

    const stockRows = state.stockMovements.map((m) => ({
      DateHeure: m.timestamp,
      Type: m.type,
      Produit: m.productName,
      Qte: m.qty,
      Prix_DH: m.unitPrice,
      Qui: m.who,
      Tiers: m.party,
      Lieu: m.location,
    }));
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(stockRows), 'Mouvements_Stock');

    XLSX.writeFile(wb, `STE-BELHAJ-SUD-Backup-${nowTimestamp().slice(0, 10)}.xlsx`);
    showToast(
      tr(
        language,
        'Export Excel complet téléchargé',
        'تم تحميل ملف إكسل الكامل',
        'Full Excel export downloaded'
      ),
      'success'
    );
  };

  const exportReportExcel = (rows: Record<string, string | number>[], sheetName: string) => {
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows), sheetName.slice(0, 30));
    XLSX.writeFile(wb, `STE-BELHAJ-SUD-${sheetName}-${nowTimestamp().slice(0, 10)}.xlsx`);
    showToast(
      tr(
        language,
        `Fichier Excel "${sheetName}" exporté`,
        `تم تصدير ملف إكسل "${sheetName}"`,
        `Excel file "${sheetName}" exported`
      ),
      'success'
    );
  };

  const setLanguage = (nextLang: Language) => {
    const clean = normalizeLanguage(nextLang);
    saveLanguage(clean);
    setState((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        language: clean,
      },
    }));
  };

  const toggleLanguage = () => {
    const idx = LANGUAGE_OPTIONS.findIndex((o) => o.code === language);
    const next = LANGUAGE_OPTIONS[(idx + 1) % LANGUAGE_OPTIONS.length].code;
    setLanguage(next);
  };

  const toggleDarkMode = () => {
    setState((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        darkMode: !prev.settings.darkMode,
      },
    }));
  };

  const getStockLevel = (p: Product) => {
    const total = p.stockShop + p.stockWarehouse;
    if (p.isNew && total > 0 && p.soldThisMonth === 0) {
      return { label: translateTerm('Nouveau', language), color: 'blue' as const, total };
    }
    if (total === 0) return { label: translateTerm('Rupture', language), color: 'red' as const, total };
    if (total < state.settings.stockLowThreshold) return { label: translateTerm('Faible', language), color: 'yellow' as const, total };
    return { label: translateTerm('Bon', language), color: 'green' as const, total };
  };

  const resetDemoData = () => {
    const currentLang = language;
    const resetState: AppState = {
      ...INITIAL_STATE,
      products: INITIAL_PRODUCTS,
      stockMovements: [],
      settings: {
        ...INITIAL_STATE.settings,
        language: currentLang,
      },
    };
    setState(resetState);
    localStorage.removeItem(STORAGE_KEY);
    saveLanguage(currentLang);
    showToast(
      tr(
        currentLang,
        'Données réinitialisées (0 produit)',
        'تمت إعادة تعيين البيانات (0 منتج)',
        'Data reset (0 products)'
      ),
      'info'
    );
  };

  const isOwner = Boolean(activeRoleDef?.isOwner || currentUser?.role === 'owner');
  const requireOwner = () => {
    if (isOwner) return true;
    showToast(
      tr(language, 'Accès refusé - Propriétaire seul', 'تم رفض الوصول - المالك فقط', 'Access denied - Owner only'),
      'error'
    );
    return false;
  };
  const canDo = (task: TaskPermissionKey, u: UserAccount | null = currentUser) =>
    canRoleDoTask(u, task, rolesStore);
  const canSeeFinance = Boolean(
    isOwner || canRoleDoAction(currentUser, 'accounting', 'view', rolesStore)
  );
  const canSeeSalaries = Boolean(
    isOwner || canRoleDoAction(currentUser, 'workers', 'view', rolesStore)
  );

  return (
    <AppContext.Provider
      value={{
        state,
        setState,
        currentUser,
        activePage,
        setActivePage,
        focusTarget,
        setFocusTarget,
        clearFocusTarget,
        loginWithPin,
        adminEmail,
        adminSetupRequired,
        envPasswordConfigured,
        authStatusLoaded,
        setupAdmin,
        loginAsAdmin,
        loginAsEmployee,
        loginAsEmployeeCode,
        loginWithFirebaseUser,
        sendFirebasePasswordReset,
        ownerAccess,
        updateOwnerAccess,
        employeeCodes,
        nextEmployeeCode,
        createEmployeeAccess,
        updateEmployeeAccess,
        deleteEmployeeAccess,
        logout,
        canAccessPage: (page, u = currentUser) =>
          canUserAccessPage(u, page, taskPermissions, rolesStore),
        canDo,
        taskPermissions,
        toggleTaskPermission,
        resetTaskPermissionsToOwnerOnly,
        logTaskActivity,
        canSeeFinance,
        canSeeSalaries,
        isOwner,
        requireOwner,
        toast,
        showToast,
        registerBackInterceptor,
        printDoc,
        setPrintDoc,
        addSecurityLog,
        triggerBackup,
        exportFullExcel,
        exportReportExcel,
        language,
        setLanguage,
        toggleLanguage,
        toggleDarkMode,
        hideNumbers,
        toggleHideNumbers,
        t,
        getStockLevel,
        resetDemoData,
        rolesStore,
        activeRoleName,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export const useApp = () => {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
};
