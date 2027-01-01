import { PageId, TaskPermissionKey, UserAccount, UserRole } from '../types';

export const ROLES_STORAGE_KEY = 'motorxia_erp_roles_permissions_v4';
export const ROLES_UPDATED_EVENT = 'mx-roles-updated';

export type PermAction = 'view' | 'create' | 'edit' | 'delete' | 'export';

export interface ModulePerm {
  view: boolean;
  create: boolean;
  edit: boolean;
  delete: boolean;
  export: boolean;
}

export interface UnifiedRoleDef {
  id: string;
  name: string;
  arName?: string;
  email?: string;
  pin: string;
  description: string;
  mappedUserRole?: UserRole;
  isSystem?: boolean;
  isOwner?: boolean;
}

export interface StoredRolesState {
  roles: UnifiedRoleDef[];
  permissions: Record<string, Record<string, ModulePerm>>;
  userRoleAssignments: Record<string, string>;
}

export const ROLE_MODULES: { id: string; label: string; ar: string }[] = [
  { id: 'dashboard', label: 'Tableau de bord', ar: 'لوحة التحكم' },
  { id: 'products', label: 'Produits', ar: 'المنتجات' },
  { id: 'sales', label: 'Ventes', ar: 'المبيعات' },
  { id: 'clients', label: 'Clients', ar: 'العملاء' },
  { id: 'stock', label: 'Stock', ar: 'المخزون' },
  { id: 'deliveries', label: 'Livraisons', ar: 'التوصيل' },
  { id: 'orders', label: 'Commandes', ar: 'الطلبات' },
  { id: 'documents', label: 'Factures / Documents', ar: 'الفواتير والمستندات' },
  { id: 'workers', label: 'Employés', ar: 'الموظفون' },
  { id: 'targets', label: 'Objectifs', ar: 'الأهداف' },
  { id: 'accounting', label: 'Comptabilité', ar: 'المحاسبة' },
  { id: 'backup', label: 'Sauvegarde', ar: 'النسخ الاحتياطي' },
  { id: 'printing', label: 'Impression', ar: 'الطباعة' },
  { id: 'settings', label: 'Paramètres', ar: 'الإعدادات' },
  { id: 'notifications', label: 'Notifications', ar: 'الإشعارات' },
  { id: 'whatsapp', label: 'WhatsApp', ar: 'واتساب' },
  { id: 'ai', label: 'Assistant IA', ar: 'المساعد الذكي' },
];

export const EMPTY_PERM: ModulePerm = {
  view: false,
  create: false,
  edit: false,
  delete: false,
  export: false,
};

export const FULL_PERM: ModulePerm = {
  view: true,
  create: true,
  edit: true,
  delete: true,
  export: true,
};

export const DEFAULT_SIX_ROLES: UnifiedRoleDef[] = [
  {
    id: 'owner',
    name: 'Propriétaire',
    arName: 'المالك',
    pin: '1111',
    description: 'Voit tout. Seul à accéder à Comptabilité complète, Paramètres, Sauvegarde et Rôles.',
    mappedUserRole: 'owner',
    isSystem: true,
    isOwner: true,
  },
  {
    id: 'secretary',
    name: 'Secrétaire',
    arName: 'سكرتيرة',
    pin: '2222',
    description: 'Bureau seulement : Ventes, Clients, Produits (voir), Factures, Impression. Sans Supprimer.',
    mappedUserRole: 'secretary',
    isSystem: true,
  },
  {
    id: 'commercial',
    name: 'Commercial / Vente',
    arName: 'تجاري / مبيعات',
    pin: '3333',
    description: 'Ses Ventes, ses Clients, Produits (prix de vente), ses Objectifs. Sans prix d’achat ni Supprimer.',
    mappedUserRole: 'commercial',
    isSystem: true,
  },
  {
    id: 'driver',
    name: 'Chauffeur',
    arName: 'سائق',
    pin: '4444',
    description: 'Livraisons du jour seulement (Nom, Tél, Adresse). Statut : En route, Livrée, Retour.',
    mappedUserRole: 'driver',
    isSystem: true,
  },
  {
    id: 'warehouse',
    name: 'Magasinier',
    arName: 'أمين المخزن',
    pin: '5555',
    description: 'Stock / Magasin seulement : Produits, Quantités, Prix d’achat. Sans ventes ni prix de vente.',
    mappedUserRole: 'warehouse',
    isSystem: true,
  },
  {
    id: 'worker',
    name: 'Gardien',
    arName: 'حارس',
    pin: '6666',
    description: 'Surveillance seulement : Stock du jour (quantités) + Alertes. Aucun prix, aucune modification.',
    mappedUserRole: 'worker',
    isSystem: true,
  },
];

export function buildEmptyModuleMap(): Record<string, ModulePerm> {
  const map: Record<string, ModulePerm> = {};
  for (const m of ROLE_MODULES) {
    map[m.id] = { ...EMPTY_PERM };
  }
  return map;
}

export function buildFullModuleMap(): Record<string, ModulePerm> {
  const map: Record<string, ModulePerm> = {};
  for (const m of ROLE_MODULES) {
    map[m.id] = { ...FULL_PERM };
  }
  return map;
}

export function buildDefaultPermissions(): Record<string, Record<string, ModulePerm>> {
  // 1. Propriétaire - PIN 1111 - TOUT COCHÉ
  const owner = buildFullModuleMap();

  // 2. Secrétaire - PIN 2222 - BUREAU & VENTES
  const secretary = buildEmptyModuleMap();
  secretary.dashboard = { view: true, create: false, edit: false, delete: false, export: false };
  secretary.sales = { view: true, create: true, edit: true, delete: false, export: true };
  secretary.clients = { view: true, create: true, edit: true, delete: false, export: true };
  secretary.products = { view: true, create: true, edit: true, delete: false, export: false };
  secretary.stock = { view: true, create: true, edit: true, delete: false, export: false };
  secretary.orders = { view: true, create: true, edit: true, delete: false, export: false };
  secretary.documents = { view: true, create: true, edit: false, delete: false, export: true };
  secretary.printing = { view: true, create: false, edit: false, delete: false, export: true };
  secretary.notifications = { view: true, create: false, edit: false, delete: false, export: false };

  // 3. Commercial / Vente - PIN 3333 - VENTE & STOCK PARTAGÉ
  const commercial = buildEmptyModuleMap();
  commercial.dashboard = { view: true, create: false, edit: false, delete: false, export: false };
  commercial.products = { view: true, create: true, edit: true, delete: false, export: false };
  commercial.stock = { view: true, create: true, edit: true, delete: false, export: false };
  commercial.clients = { view: true, create: true, edit: true, delete: false, export: false };
  commercial.sales = { view: true, create: true, edit: true, delete: false, export: false };
  commercial.orders = { view: true, create: true, edit: true, delete: false, export: false };
  commercial.documents = { view: true, create: true, edit: false, delete: false, export: false };
  commercial.targets = { view: true, create: false, edit: false, delete: false, export: false };
  commercial.notifications = { view: true, create: false, edit: false, delete: false, export: false };

  // 4. Chauffeur - PIN 4444 - LIVRAISONS & VENTES
  const driver = buildEmptyModuleMap();
  driver.dashboard = { view: true, create: false, edit: false, delete: false, export: false };
  driver.products = { view: true, create: true, edit: true, delete: false, export: false };
  driver.stock = { view: true, create: true, edit: true, delete: false, export: false };
  driver.sales = { view: true, create: true, edit: true, delete: false, export: false };
  driver.deliveries = { view: true, create: false, edit: true, delete: false, export: false };
  driver.clients = { view: true, create: false, edit: false, delete: false, export: false };
  driver.notifications = { view: true, create: false, edit: false, delete: false, export: false };

  // 5. Magasinier - PIN 5555 - STOCK / PRODUITS / VENTES
  const warehouse = buildEmptyModuleMap();
  warehouse.dashboard = { view: true, create: false, edit: false, delete: false, export: false };
  warehouse.products = { view: true, create: true, edit: true, delete: false, export: false };
  warehouse.stock = { view: true, create: true, edit: true, delete: false, export: false };
  warehouse.sales = { view: true, create: true, edit: true, delete: false, export: false };
  warehouse.notifications = { view: true, create: false, edit: false, delete: false, export: false };

  // 6. Employé polyvalent / Gardien - PIN 6666 - STOCK & VENTES PARTAGÉ
  const worker = buildEmptyModuleMap();
  worker.dashboard = { view: true, create: false, edit: false, delete: false, export: false };
  worker.products = { view: true, create: true, edit: true, delete: false, export: false };
  worker.stock = { view: true, create: true, edit: true, delete: false, export: false };
  worker.sales = { view: true, create: true, edit: true, delete: false, export: false };
  worker.notifications = { view: true, create: false, edit: false, delete: false, export: false };

  return {
    owner,
    secretary,
    commercial,
    driver,
    warehouse,
    worker,
  };
}

export const PAGE_TO_MODULE: Record<PageId, string> = {
  dashboard: 'dashboard',
  products: 'products',
  'price-review': 'products',
  sales: 'sales',
  caisse: 'sales',
  orders: 'orders',
  delivery: 'deliveries',
  clients: 'clients',
  stock: 'stock',
  documents: 'documents',
  returns: 'documents',
  workers: 'workers',
  attendance: 'workers',
  targets: 'targets',
  expenses: 'accounting',
  debts: 'accounting',
  reports: 'accounting',
  contracts: 'accounting',
  offers: 'accounting',
  suppliers: 'accounting',
  distributors: 'accounting',
  settings: 'settings',
  company: 'settings',
  advice: 'settings',
  'growth-2027': 'settings',
  security: 'settings',
  audit: 'settings',
  backup: 'backup',
  printing: 'printing',
  notifications: 'notifications',
  notes: 'notifications',
};

const LANDING_PAGES: PageId[] = [
  'dashboard',
  'delivery',
  'sales',
  'products',
  'stock',
  'clients',
  'documents',
  'orders',
  'workers',
  'targets',
  'expenses',
  'printing',
  'backup',
  'settings',
  'notifications',
];

export function loadRolesStore(): StoredRolesState {
  const defaults = buildDefaultPermissions();
  const fallback: StoredRolesState = {
    roles: DEFAULT_SIX_ROLES,
    permissions: defaults,
    userRoleAssignments: {},
  };
  try {
    const raw = localStorage.getItem(ROLES_STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<StoredRolesState>;
    const rawRoles = Array.isArray(parsed.roles) && parsed.roles.length > 0 ? parsed.roles : DEFAULT_SIX_ROLES;

    const roles: UnifiedRoleDef[] = rawRoles.map((r) => {
      const defMatch = DEFAULT_SIX_ROLES.find((d) => d.id === r.id);
      return {
        ...defMatch,
        ...r,
        email: typeof r.email === 'string' && r.email.trim() ? r.email.trim().toLowerCase() : defMatch?.email,
        pin:
          typeof r.pin === 'string' && r.pin.trim().length >= 2 && r.pin.trim().length <= 32
            ? r.pin.trim()
            : defMatch?.pin || '0000',
        isOwner: r.id === 'owner' || Boolean(r.isOwner),
      };
    });

    const permissions: Record<string, Record<string, ModulePerm>> = { ...defaults };
    if (parsed.permissions && typeof parsed.permissions === 'object') {
      for (const role of roles) {
        const savedMap = parsed.permissions[role.id];
        if (savedMap && typeof savedMap === 'object') {
          const merged: Record<string, ModulePerm> = {};
          for (const m of ROLE_MODULES) {
            merged[m.id] = savedMap[m.id]
              ? { ...EMPTY_PERM, ...savedMap[m.id] }
              : defaults[role.id]?.[m.id]
              ? { ...defaults[role.id][m.id] }
              : { ...EMPTY_PERM };
          }
          if (role.isOwner) {
            merged.settings = { ...FULL_PERM };
          }
          permissions[role.id] = merged;
        }
      }
    }

    const userRoleAssignments =
      parsed.userRoleAssignments && typeof parsed.userRoleAssignments === 'object'
        ? parsed.userRoleAssignments
        : {};

    return { roles, permissions, userRoleAssignments };
  } catch {
    return fallback;
  }
}

export function saveRolesStore(next: StoredRolesState): void {
  try {
    localStorage.setItem(ROLES_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore storage quota errors
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(ROLES_UPDATED_EVENT, { detail: next }));
  }
}

export function resolveRoleIdForUser(user: UserAccount | null | undefined, store: StoredRolesState): string {
  if (!user) return 'worker';
  const assigned = store.userRoleAssignments[user.id];
  if (assigned && store.roles.some((r) => r.id === assigned)) {
    return assigned;
  }
  const byPin = store.roles.find((r) => r.pin === user.pin);
  if (byPin) return byPin.id;

  if (store.roles.some((r) => r.id === user.role)) {
    return user.role;
  }
  return store.roles[0]?.id || 'worker';
}

export function resolveRoleForUser(
  user: UserAccount | null | undefined,
  store: StoredRolesState
): UnifiedRoleDef {
  const roleId = resolveRoleIdForUser(user, store);
  return store.roles.find((r) => r.id === roleId) || store.roles[0] || DEFAULT_SIX_ROLES[5];
}

export function getRoleDisplayName(
  user: UserAccount | null | undefined,
  store: StoredRolesState,
  language?: string
): string {
  const roleDef = resolveRoleForUser(user, store);
  if ((language === 'ar' || language === 'darija') && roleDef.arName) {
    return roleDef.arName;
  }
  return roleDef.name;
}

export function getPermissionsForRole(roleId: string, store: StoredRolesState): Record<string, ModulePerm> {
  const role = store.roles.find((r) => r.id === roleId);
  const existing = store.permissions[roleId] || {};
  const result: Record<string, ModulePerm> = {};
  for (const m of ROLE_MODULES) {
    result[m.id] = existing[m.id] ? { ...EMPTY_PERM, ...existing[m.id] } : { ...EMPTY_PERM };
  }
  if (role?.isOwner) {
    result.settings = { ...FULL_PERM };
  }
  return result;
}

export function canRoleViewPage(
  user: UserAccount | null | undefined,
  page: PageId,
  store: StoredRolesState
): boolean {
  if (!user || user.blocked) return false;
  const roleDef = resolveRoleForUser(user, store);
  if (roleDef.isOwner) return true;
  // Employees management is strictly Admin only
  if (page === 'workers' || page === 'attendance' || page === 'security' || page === 'settings' || page === 'backup') {
    return false;
  }
  const perms = getPermissionsForRole(roleDef.id, store);
  const moduleId = PAGE_TO_MODULE[page];
  if (!moduleId) return false;
  if (page === 'price-review') {
    return Boolean(perms.products?.view && perms.products?.edit && canSeeSalePrice(user, store));
  }
  return Boolean(perms[moduleId]?.view);
}

export function canRoleDoAction(
  user: UserAccount | null | undefined,
  moduleId: string,
  action: PermAction,
  store: StoredRolesState
): boolean {
  if (!user || user.blocked) return false;
  const roleDef = resolveRoleForUser(user, store);
  if (roleDef.isOwner) return true;
  const perms = getPermissionsForRole(roleDef.id, store);
  return Boolean(perms[moduleId]?.[action]);
}

export function canRoleDoTask(
  user: UserAccount | null | undefined,
  task: TaskPermissionKey,
  store: StoredRolesState
): boolean {
  if (!user || user.blocked) return false;
  const roleDef = resolveRoleForUser(user, store);
  if (roleDef.isOwner) return true;
  const perms = getPermissionsForRole(roleDef.id, store);

  switch (task) {
    case 'delete_records':
      return Boolean(
        perms.products?.delete ||
          perms.clients?.delete ||
          perms.sales?.delete ||
          perms.stock?.delete ||
          perms.documents?.delete
      );
    case 'sales_caisse':
      return Boolean(perms.sales?.view);
    case 'stock_io':
      return Boolean(perms.stock?.view);
    case 'clients':
      return Boolean(perms.clients?.view);
    case 'orders':
      return Boolean(perms.orders?.view);
    case 'products_view':
      return Boolean(perms.products?.view);
    case 'delivery':
      return Boolean(perms.deliveries?.view);
    case 'documents':
      return Boolean(perms.documents?.view);
    case 'salary':
    case 'attendance':
      return Boolean(perms.workers?.view);
    case 'edit_prices':
      return Boolean(perms.products?.edit);
    default:
      return false;
  }
}

export function canSeePurchasePrice(user: UserAccount | null | undefined, store: StoredRolesState): boolean {
  if (!user || user.blocked) return false;
  const role = resolveRoleForUser(user, store);
  if (role.isOwner || role.id === 'warehouse') return true;
  return canRoleDoAction(user, 'accounting', 'view', store);
}

export function canSeeSalePrice(user: UserAccount | null | undefined, store: StoredRolesState): boolean {
  if (!user || user.blocked) return false;
  const role = resolveRoleForUser(user, store);
  if (role.isOwner) return true;
  return true;
}

export function canSeeMargin(user: UserAccount | null | undefined, store: StoredRolesState): boolean {
  if (!user || user.blocked) return false;
  const role = resolveRoleForUser(user, store);
  if (role.isOwner) return true;
  return canRoleDoAction(user, 'accounting', 'view', store);
}

export function getFirstAccessiblePageForRole(
  user: UserAccount | null | undefined,
  store: StoredRolesState
): PageId | null {
  if (!user || user.blocked) return null;
  const roleDef = resolveRoleForUser(user, store);
  if (roleDef.isOwner) return 'dashboard';
  for (const page of LANDING_PAGES) {
    if (canRoleViewPage(user, page, store)) {
      return page;
    }
  }
  return null;
}

export function findPrimaryUserForRole(
  role: UnifiedRoleDef,
  users: UserAccount[],
  store: StoredRolesState
): UserAccount | undefined {
  const assigned = users.find((u) => store.userRoleAssignments[u.id] === role.id);
  if (assigned) return assigned;
  const byPin = users.find((u) => u.pin === role.pin);
  if (byPin) return byPin;
  if (role.mappedUserRole) {
    const byRole = users.find((u) => u.role === role.mappedUserRole);
    if (byRole) return byRole;
  }
  return undefined;
}
