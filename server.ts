import 'dotenv/config';
import crypto from 'crypto';
import express, { NextFunction, Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ADMIN_EMAIL = 'belhajsudd@gmail.com';
const DEFAULT_ADMIN_PHONE = '05 28 26 79 86';
const DATA_DIR = path.resolve(__dirname, 'data');
const STORE_FILE = path.join(DATA_DIR, 'erp-store.json');
const SESSION_TTL_MS = 24 * 60 * 60 * 1000;
const RESET_OTP_TTL_MS = 10 * 60 * 1000;
const RESET_TOKEN_TTL_MS = 5 * 60 * 1000;
const RESET_MAX_ATTEMPTS = 5;
const RESET_RATE_WINDOW_MS = 5 * 60 * 1000;
const RESET_RATE_MAX = 15;

export interface EmployeeAccessRecord {
  id: string;
  name: string;
  code: string;
  email?: string;
  phone?: string;
  role: 'commercial' | 'secretary' | 'warehouse' | 'driver' | 'worker';
  createdAt: string;
  createdBy: string;
}

interface OwnerAccessRecord {
  name: string;
  email: string;
  pin: string;
  phone?: string;
  roleLabel?: string;
}

interface AdminAuthRecord {
  email: string;
  salt?: string;
  passwordHash?: string;
  configuredAt?: string;
}

interface ServerStore {
  version: number;
  nextEmployeeSeq: number;
  exampleEmployeesSeeded?: boolean;
  roleAccountsSeeded?: boolean;
  ownerAccess: OwnerAccessRecord;
  adminAuth: AdminAuthRecord;
  employees: EmployeeAccessRecord[];
  sharedState: Record<string, unknown>;
}

interface SessionInfo {
  token: string;
  userId: string;
  name: string;
  email?: string;
  code?: string;
  role: 'owner' | 'commercial' | 'secretary' | 'warehouse' | 'driver' | 'worker';
  isAdmin: boolean;
  employeeId?: string;
  createdAt: number;
  expiresAt: number;
}

const SHARED_EMPLOYEE_MUTABLE_KEYS = new Set<string>([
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

const SHARED_ADMIN_ONLY_KEYS = new Set<string>([
  'workers',
  'suppliers',
  'distributors',
  'expenses',
  'contracts',
  'offers',
  'targets',
  'priceHistory',
  'notes',
  'backups',
  'securityLogs',
  'settings',
  'taskPermissions',
]);

const ALL_SYNC_KEYS = new Set<string>([
  ...SHARED_EMPLOYEE_MUTABLE_KEYS,
  ...SHARED_ADMIN_ONLY_KEYS,
]);

const ALLOWED_EMPLOYEE_ROLES = new Set<EmployeeAccessRecord['role']>([
  'commercial',
  'secretary',
  'warehouse',
  'driver',
  'worker',
]);

const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

const formatEmployeeCode = (seq: number): string =>
  `EMP-${String(Math.max(1, seq)).padStart(3, '0')}`;

const createEmptySharedState = (): Record<string, unknown> => ({
  products: [],
  stockMovements: [],
  sales: [],
  documents: [],
  orders: [],
  clients: [],
  workers: [],
  suppliers: [],
  distributors: [],
  caisseHistory: [],
  returns: [],
  expenses: [],
  deliveries: [],
  contracts: [],
  offers: [],
  targets: [],
  priceHistory: [],
  notifications: [],
  notes: [],
  backups: [],
  securityLogs: [],
});

const createDefaultOwnerAccess = (): OwnerAccessRecord => ({
  name: 'Admin STE BELHAJ SUD',
  email: ADMIN_EMAIL,
  pin: '1111',
  phone: DEFAULT_ADMIN_PHONE,
  roleLabel: 'Propriétaire',
});

const createDefaultRoleEmployees = (): EmployeeAccessRecord[] => {
  const now = new Date().toISOString();
  return [
    {
      id: 'ec-role-secretary',
      name: 'Secrétaire',
      code: '2222',
      email: 'secretaire@belhajsud.ma',
      role: 'secretary',
      createdAt: now,
      createdBy: ADMIN_EMAIL,
    },
    {
      id: 'ec-role-commercial',
      name: 'Commercial / Vente',
      code: '3333',
      email: 'commercial@belhajsud.ma',
      role: 'commercial',
      createdAt: now,
      createdBy: ADMIN_EMAIL,
    },
    {
      id: 'ec-role-driver',
      name: 'Chauffeur',
      code: '4444',
      email: 'chauffeur@belhajsud.ma',
      role: 'driver',
      createdAt: now,
      createdBy: ADMIN_EMAIL,
    },
    {
      id: 'ec-role-warehouse',
      name: 'Magasinier',
      code: '5555',
      email: 'magasinier@belhajsud.ma',
      role: 'warehouse',
      createdAt: now,
      createdBy: ADMIN_EMAIL,
    },
    {
      id: 'ec-role-worker',
      name: 'Gardien',
      code: '6666',
      email: 'gardien@belhajsud.ma',
      role: 'worker',
      createdAt: now,
      createdBy: ADMIN_EMAIL,
    },
  ];
};

const createDefaultEmployees = (): EmployeeAccessRecord[] => {
  const now = new Date().toISOString();
  return [
    {
      id: 'ec-example-1',
      name: 'Ahmed Test',
      code: 'EMP-001',
      email: 'ahmed.test@gmail.com',
      role: 'commercial',
      createdAt: now,
      createdBy: ADMIN_EMAIL,
    },
    {
      id: 'ec-example-2',
      name: 'Youssef Test',
      code: 'EMP-002',
      email: 'youssef.test@gmail.com',
      role: 'commercial',
      createdAt: now,
      createdBy: ADMIN_EMAIL,
    },
    ...createDefaultRoleEmployees(),
  ];
};

const createDefaultStore = (): ServerStore => ({
  version: 1,
  nextEmployeeSeq: 3,
  exampleEmployeesSeeded: true,
  roleAccountsSeeded: true,
  ownerAccess: createDefaultOwnerAccess(),
  adminAuth: { email: ADMIN_EMAIL },
  employees: createDefaultEmployees(),
  sharedState: createEmptySharedState(),
});

const ensureDataDir = () => {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
};

const loadStore = (): ServerStore => {
  try {
    ensureDataDir();
    if (!fs.existsSync(STORE_FILE)) {
      const initial = createDefaultStore();
      saveStore(initial);
      return initial;
    }
    const raw = fs.readFileSync(STORE_FILE, 'utf-8');
    const parsed = JSON.parse(raw) as Partial<ServerStore>;
    const shared =
      parsed.sharedState && typeof parsed.sharedState === 'object' && !Array.isArray(parsed.sharedState)
        ? { ...createEmptySharedState(), ...parsed.sharedState }
        : createEmptySharedState();
    // Never resurrect demo products if products is missing or invalid
    if (!Array.isArray(shared.products)) {
      shared.products = [];
    }
    const existingEmployees = Array.isArray(parsed.employees) ? [...parsed.employees] : [];
    const shouldSeedExamples = !parsed.exampleEmployeesSeeded && existingEmployees.length === 0;
    let employees = shouldSeedExamples ? createDefaultEmployees() : existingEmployees;
    let didMutate = shouldSeedExamples;

    // One-time migration: add the 5 default role accounts (2222..6666) without touching existing employees or products
    if (!parsed.roleAccountsSeeded && !shouldSeedExamples) {
      const roleDefaults = createDefaultRoleEmployees();
      for (const def of roleDefaults) {
        const hasCode = employees.some((e) => e.code.trim().toUpperCase() === def.code);
        const hasId = employees.some((e) => e.id === def.id);
        const hasEmail = def.email
          ? employees.some((e) => e.email && e.email.trim().toLowerCase() === def.email)
          : false;
        if (!hasCode && !hasId && !hasEmail) {
          employees.push(def);
          didMutate = true;
        }
      }
    }

    const loadedSeq =
      typeof parsed.nextEmployeeSeq === 'number' && parsed.nextEmployeeSeq >= 1
        ? parsed.nextEmployeeSeq
        : 1;
    const nextEmployeeSeq = shouldSeedExamples ? Math.max(loadedSeq, 3) : loadedSeq;

    const rawOwner = parsed.ownerAccess;
    const ownerAccess: OwnerAccessRecord = {
      name:
        typeof rawOwner?.name === 'string' && rawOwner.name.trim().length > 0
          ? rawOwner.name.trim()
          : 'Admin STE BELHAJ SUD',
      email:
        typeof rawOwner?.email === 'string' && rawOwner.email.trim().length > 0
          ? rawOwner.email.trim().toLowerCase()
          : ADMIN_EMAIL,
      pin:
        typeof rawOwner?.pin === 'string' && rawOwner.pin.trim().length >= 2
          ? rawOwner.pin.trim().toUpperCase()
          : '1111',
      phone:
        typeof rawOwner?.phone === 'string' && rawOwner.phone.trim().length > 0
          ? rawOwner.phone.trim()
          : DEFAULT_ADMIN_PHONE,
      roleLabel:
        typeof rawOwner?.roleLabel === 'string' && rawOwner.roleLabel.trim().length > 0
          ? rawOwner.roleLabel.trim()
          : 'Propriétaire',
    };

    const loaded: ServerStore = {
      version: typeof parsed.version === 'number' && parsed.version >= 1 ? parsed.version : 1,
      nextEmployeeSeq,
      exampleEmployeesSeeded: true,
      roleAccountsSeeded: true,
      ownerAccess,
      adminAuth: {
        email: ADMIN_EMAIL,
        salt: typeof parsed.adminAuth?.salt === 'string' ? parsed.adminAuth.salt : undefined,
        passwordHash:
          typeof parsed.adminAuth?.passwordHash === 'string'
            ? parsed.adminAuth.passwordHash
            : undefined,
        configuredAt:
          typeof parsed.adminAuth?.configuredAt === 'string'
            ? parsed.adminAuth.configuredAt
            : undefined,
      },
      employees,
      sharedState: shared,
    };
    if (didMutate || !parsed.roleAccountsSeeded || !parsed.ownerAccess) {
      saveStore(loaded);
    }
    return loaded;
  } catch (err) {
    console.error('Failed to load ERP store, initializing empty store:', err);
    return createDefaultStore();
  }
};

const saveStore = (store: ServerStore) => {
  try {
    ensureDataDir();
    const tmpFile = `${STORE_FILE}.tmp`;
    fs.writeFileSync(tmpFile, JSON.stringify(store), 'utf-8');
    fs.renameSync(tmpFile, STORE_FILE);
  } catch (err) {
    console.error('Failed to persist ERP store:', err);
  }
};

const serverStore: ServerStore = loadStore();
const sessions = new Map<string, SessionInfo>();

const hashPassword = (password: string, salt?: string): { salt: string; hash: string } => {
  const actualSalt = salt || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, actualSalt, 64).toString('hex');
  return { salt: actualSalt, hash: derived };
};

const verifyScryptPassword = (password: string, salt: string, storedHashHex: string): boolean => {
  try {
    const derived = crypto.scryptSync(password, salt, 64);
    const stored = Buffer.from(storedHashHex, 'hex');
    if (derived.length !== stored.length) return false;
    return crypto.timingSafeEqual(derived, stored);
  } catch {
    return false;
  }
};

const verifyPlainSecret = (input: string, expected: string): boolean => {
  const a = crypto.createHash('sha256').update(input, 'utf8').digest();
  const b = crypto.createHash('sha256').update(expected, 'utf8').digest();
  return crypto.timingSafeEqual(a, b);
};

const getEnvAdminPassword = (): string => (process.env.ADMIN_PASSWORD || '').trim();

const isAdminSetupRequired = (): boolean => {
  if (getEnvAdminPassword().length > 0) return false;
  return !(serverStore.adminAuth.passwordHash && serverStore.adminAuth.salt);
};

const createSession = (info: Omit<SessionInfo, 'token' | 'createdAt' | 'expiresAt'>): SessionInfo => {
  const now = Date.now();
  const token = crypto.randomBytes(32).toString('hex');
  const session: SessionInfo = {
    ...info,
    token,
    createdAt: now,
    expiresAt: now + SESSION_TTL_MS,
  };
  sessions.set(token, session);
  return session;
};

const revokeEmployeeSessions = (employeeId: string) => {
  for (const [token, s] of sessions.entries()) {
    if (s.employeeId === employeeId) {
      sessions.delete(token);
    }
  }
};

const revokeAdminSessions = () => {
  for (const [token, s] of sessions.entries()) {
    if (s.isAdmin) {
      sessions.delete(token);
    }
  }
};

interface ResetChallenge {
  resetId: string;
  accountType: 'admin' | 'employee';
  employeeId?: string;
  accountLabel: string;
  channel: 'email' | 'phone';
  salt: string;
  otpHashHex: string;
  attempts: number;
  expiresAt: number;
}

interface ResetVerifiedToken {
  token: string;
  accountType: 'admin' | 'employee';
  employeeId?: string;
  accountLabel: string;
  expiresAt: number;
}

const resetChallenges = new Map<string, ResetChallenge>();
const resetTokens = new Map<string, ResetVerifiedToken>();
const resetRateLimits = new Map<string, { count: number; resetAt: number }>();

const isResetDemoMode = (): boolean => process.env.RESET_DEMO_MODE !== 'false';

const sha256SaltedHex = (salt: string, value: string): string =>
  crypto.createHash('sha256').update(`${salt}:${value}`, 'utf8').digest('hex');

const verifySaltedSha256 = (value: string, salt: string, storedHashHex: string): boolean => {
  try {
    const computed = Buffer.from(sha256SaltedHex(salt, value), 'hex');
    const stored = Buffer.from(storedHashHex, 'hex');
    if (computed.length !== stored.length) return false;
    return crypto.timingSafeEqual(computed, stored);
  } catch {
    return false;
  }
};

const normalizePhoneDigits = (value: string): string => value.replace(/\D/g, '');

const phonesMatch = (rawInput: string, rawStored?: string): boolean => {
  if (!rawStored) return false;
  const a = normalizePhoneDigits(rawInput);
  const b = normalizePhoneDigits(rawStored);
  if (a.length < 8 || b.length < 8) return false;
  if (a === b) return true;
  if (a.length >= 9 && b.length >= 9) {
    return a.slice(-9) === b.slice(-9);
  }
  return false;
};

const getAdminPhones = (): string[] => {
  const phones = [DEFAULT_ADMIN_PHONE];
  if (serverStore.ownerAccess?.phone && serverStore.ownerAccess.phone.trim().length >= 8) {
    phones.push(serverStore.ownerAccess.phone.trim());
  }
  const settings = serverStore.sharedState.settings;
  if (settings && typeof settings === 'object' && !Array.isArray(settings)) {
    const s = settings as Record<string, unknown>;
    for (const key of ['phone', 'companyPhone', 'tel', 'whatsapp']) {
      const val = s[key];
      if (typeof val === 'string' && val.trim().length >= 8) {
        phones.push(val.trim());
      }
    }
  }
  return phones;
};

const cleanupExpiredResets = () => {
  const now = Date.now();
  for (const [id, c] of resetChallenges.entries()) {
    if (c.expiresAt < now) resetChallenges.delete(id);
  }
  for (const [tok, t] of resetTokens.entries()) {
    if (t.expiresAt < now) resetTokens.delete(tok);
  }
  for (const [key, r] of resetRateLimits.entries()) {
    if (r.resetAt < now) resetRateLimits.delete(key);
  }
};

const checkResetRateLimit = (clientKey: string): boolean => {
  cleanupExpiredResets();
  const now = Date.now();
  const existing = resetRateLimits.get(clientKey);
  if (!existing || existing.resetAt < now) {
    resetRateLimits.set(clientKey, { count: 1, resetAt: now + RESET_RATE_WINDOW_MS });
    return true;
  }
  if (existing.count >= RESET_RATE_MAX) return false;
  existing.count += 1;
  return true;
};

const extractBearerToken = (req: Request): string | null => {
  const header = req.headers.authorization;
  if (!header || typeof header !== 'string') return null;
  if (!header.startsWith('Bearer ')) return null;
  const token = header.slice(7).trim();
  return token.length > 0 ? token : null;
};

interface AuthedRequest extends Request {
  session?: SessionInfo;
}

const requireAuth = (req: AuthedRequest, res: Response, next: NextFunction) => {
  const token = extractBearerToken(req);
  if (!token) {
    res.status(401).json({ error: 'Authentification requise.' });
    return;
  }
  const session = sessions.get(token);
  if (!session || session.expiresAt < Date.now()) {
    if (session) sessions.delete(token);
    res.status(401).json({ error: 'Session expirée. Veuillez vous reconnecter.' });
    return;
  }
  // Immediately invalidate employee sessions if their code was deleted by Admin
  if (!session.isAdmin && session.employeeId) {
    const stillActive = serverStore.employees.some((e) => e.id === session.employeeId);
    if (!stillActive) {
      sessions.delete(token);
      res.status(401).json({ error: 'Votre code employé a été supprimé par l’Admin.' });
      return;
    }
  }
  req.session = session;
  next();
};

const requireAdmin = (req: AuthedRequest, res: Response, next: NextFunction) => {
  requireAuth(req, res, () => {
    if (!req.session?.isAdmin) {
      res.status(403).json({ error: 'Accès réservé à l’Admin uniquement.' });
      return;
    }
    next();
  });
};

const serializeSessionUser = (session: SessionInfo) => ({
  id: session.userId,
  name: session.name,
  email: session.email,
  code: session.code,
  role: session.role,
  isAdmin: session.isAdmin,
  employeeId: session.employeeId,
});

const appendServerSecurityLog = (user: string, role: string, action: string, details: string) => {
  const existing = Array.isArray(serverStore.sharedState.securityLogs)
    ? (serverStore.sharedState.securityLogs as Array<Record<string, unknown>>)
    : [];
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  const timestamp = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
  serverStore.sharedState.securityLogs = [
    {
      id: `sl-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      timestamp,
      user,
      role,
      action,
      details,
    },
    ...existing.slice(0, 149),
  ];
};

const app = express();
app.use(express.json({ limit: '15mb' }));

// Health endpoint
app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    aiConfigured: Boolean(process.env.GEMINI_API_KEY),
  });
});

// ---------------- AUTH ROUTES ----------------

app.get('/api/auth/status', (_req, res) => {
  res.json({
    adminEmail: ADMIN_EMAIL,
    adminSetupRequired: isAdminSetupRequired(),
    envPasswordConfigured: getEnvAdminPassword().length > 0,
  });
});

// One-time first-run setup when ADMIN_PASSWORD env var is not configured
app.post('/api/auth/admin/setup', (req, res) => {
  if (!isAdminSetupRequired()) {
    res.status(409).json({
      error: 'Le mot de passe Admin est déjà configuré.',
    });
    return;
  }

  const { email, password, confirmPassword } = req.body as {
    email?: unknown;
    password?: unknown;
    confirmPassword?: unknown;
  };

  if (typeof email !== 'string' || email.trim().toLowerCase() !== ADMIN_EMAIL) {
    res.status(400).json({ error: `Email Admin invalide. Utilisez ${ADMIN_EMAIL}.` });
    return;
  }
  if (typeof password !== 'string' || password.trim().length < 6) {
    res.status(400).json({ error: 'Le mot de passe doit contenir au moins 6 caractères.' });
    return;
  }
  if (typeof confirmPassword === 'string' && password !== confirmPassword) {
    res.status(400).json({ error: 'Les mots de passe ne correspondent pas.' });
    return;
  }

  const { salt, hash } = hashPassword(password);
  serverStore.adminAuth = {
    email: ADMIN_EMAIL,
    salt,
    passwordHash: hash,
    configuredAt: new Date().toISOString(),
  };
  serverStore.version += 1;
  appendServerSecurityLog('Admin STE BELHAJ SUD', 'owner', 'Configuration Admin', 'Mot de passe Admin initial configuré.');
  saveStore(serverStore);

  const session = createSession({
    userId: 'u-owner',
    name: 'Admin STE BELHAJ SUD',
    email: ADMIN_EMAIL,
    role: 'owner',
    isAdmin: true,
  });

  res.json({
    token: session.token,
    user: serializeSessionUser(session),
    version: serverStore.version,
    state: serverStore.sharedState,
    ownerAccess: serverStore.ownerAccess,
    employees: serverStore.employees,
    nextCode: formatEmployeeCode(serverStore.nextEmployeeSeq),
  });
});

app.post('/api/auth/admin/login', (req, res) => {
  if (isAdminSetupRequired()) {
    res.status(409).json({
      error: 'Configuration initiale requise : choisissez d’abord votre mot de passe Admin.',
      setupRequired: true,
    });
    return;
  }

  const { email, password } = req.body as {
    email?: unknown;
    password?: unknown;
  };

  if (typeof email !== 'string' || typeof password !== 'string') {
    res.status(400).json({ error: 'Email et mot de passe requis.' });
    return;
  }

  if (email.trim().toLowerCase() !== ADMIN_EMAIL) {
    res.status(401).json({ error: 'Email ou mot de passe Admin incorrect.' });
    return;
  }

  const envPassword = getEnvAdminPassword();
  let ok = false;
  if (envPassword.length > 0) {
    ok = verifyPlainSecret(password, envPassword);
  } else if (serverStore.adminAuth.salt && serverStore.adminAuth.passwordHash) {
    ok = verifyScryptPassword(password, serverStore.adminAuth.salt, serverStore.adminAuth.passwordHash);
  }

  if (!ok) {
    res.status(401).json({ error: 'Email ou mot de passe Admin incorrect.' });
    return;
  }

  const session = createSession({
    userId: 'u-owner',
    name: 'Admin STE BELHAJ SUD',
    email: ADMIN_EMAIL,
    role: 'owner',
    isAdmin: true,
  });

  appendServerSecurityLog('Admin STE BELHAJ SUD', 'owner', 'Connexion Admin', ADMIN_EMAIL);
  serverStore.version += 1;
  saveStore(serverStore);

  res.json({
    token: session.token,
    user: serializeSessionUser(session),
    version: serverStore.version,
    state: serverStore.sharedState,
    ownerAccess: serverStore.ownerAccess,
    employees: serverStore.employees,
    nextCode: formatEmployeeCode(serverStore.nextEmployeeSeq),
  });
});

app.post('/api/auth/employee/login', (req, res) => {
  const { email, code } = req.body as { email?: unknown; code?: unknown };
  const cleanEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
  const cleanCode = typeof code === 'string' ? code.trim().toLowerCase() : '';

  if (!cleanEmail) {
    res.status(400).json({ error: 'Entrez votre Email employé.' });
    return;
  }
  if (!cleanCode) {
    res.status(400).json({ error: 'Entrez votre Code employé (ex: EMP-001).' });
    return;
  }

  const byEmail = serverStore.employees.find(
    (emp) => typeof emp.email === 'string' && emp.email.trim().length > 0 && emp.email.trim().toLowerCase() === cleanEmail
  );
  const byCode = serverStore.employees.find(
    (emp) => emp.code.trim().toLowerCase() === cleanCode
  );

  if (byEmail && byEmail.code.trim().toLowerCase() !== cleanCode) {
    res.status(401).json({ error: 'Code incorrect' });
    return;
  }
  if (byCode && (!byCode.email || byCode.email.trim().toLowerCase() !== cleanEmail)) {
    res.status(401).json({ error: 'Email incorrect' });
    return;
  }
  if (!byEmail || !byCode || byEmail.id !== byCode.id) {
    res.status(401).json({ error: 'Email ou Code employé incorrect.' });
    return;
  }

  const matched = byEmail;

  const session = createSession({
    userId: `emp-${matched.id}`,
    name: matched.name,
    email: matched.email,
    code: matched.code,
    role: matched.role,
    isAdmin: false,
    employeeId: matched.id,
  });

  appendServerSecurityLog(
    `${matched.name} (${matched.code})`,
    matched.role,
    'Connexion Employé',
    matched.email ? `${matched.code} · ${matched.email}` : matched.code
  );
  serverStore.version += 1;
  saveStore(serverStore);

  res.json({
    token: session.token,
    user: serializeSessionUser(session),
    version: serverStore.version,
    state: serverStore.sharedState,
  });
});

app.get('/api/auth/me', requireAuth, (req: AuthedRequest, res) => {
  const session = req.session!;
  res.json({
    user: serializeSessionUser(session),
    version: serverStore.version,
  });
});

app.post('/api/auth/logout', (req, res) => {
  const token = extractBearerToken(req);
  if (token) {
    sessions.delete(token);
  }
  res.json({ ok: true });
});

// ---------------- PASSWORD / CODE RESET (3-STEP FLOW, ADMIN + EMPLOYEE) ----------------

app.post('/api/auth/reset/request', (req, res) => {
  const clientKey = req.ip || 'unknown';
  if (!checkResetRateLimit(clientKey)) {
    res.status(429).json({
      error: 'Trop de demandes. Veuillez réessayer dans quelques minutes.',
    });
    return;
  }

  const { identifier, mode } = req.body as {
    identifier?: unknown;
    mode?: unknown;
  };

  if (typeof identifier !== 'string' || identifier.trim().length < 4 || identifier.trim().length > 120) {
    res.status(400).json({ error: 'Entrez votre Email ou votre numéro de téléphone.' });
    return;
  }

  const raw = identifier.trim();
  const isEmailInput = raw.includes('@');
  const cleanLower = raw.toLowerCase();
  const ownerEmail = (serverStore.ownerAccess?.email || ADMIN_EMAIL).trim().toLowerCase();
  const adminMatched = isEmailInput
    ? cleanLower === ADMIN_EMAIL || cleanLower === ownerEmail
    : getAdminPhones().some((p) => phonesMatch(raw, p));

  const matchedEmployee = serverStore.employees.find((emp) => {
    if (isEmailInput) {
      return typeof emp.email === 'string' && emp.email.trim().toLowerCase() === cleanLower;
    }
    return phonesMatch(raw, emp.phone);
  });

  let accountType: 'admin' | 'employee' | null = null;
  let employeeId: string | undefined;
  let accountLabel = '';

  const preferredMode = mode === 'admin' || mode === 'employee' ? mode : null;
  if (preferredMode === 'admin' && adminMatched) {
    accountType = 'admin';
    accountLabel = 'Admin STE BELHAJ SUD';
  } else if (preferredMode === 'employee' && matchedEmployee) {
    accountType = 'employee';
    employeeId = matchedEmployee.id;
    accountLabel = matchedEmployee.name;
  } else if (adminMatched) {
    accountType = 'admin';
    accountLabel = 'Admin STE BELHAJ SUD';
  } else if (matchedEmployee) {
    accountType = 'employee';
    employeeId = matchedEmployee.id;
    accountLabel = matchedEmployee.name;
  }

  if (!accountType) {
    res.status(404).json({
      error: 'Aucun compte Admin ou Employé trouvé avec cet Email ou ce numéro de téléphone.',
    });
    return;
  }

  if (accountType === 'admin' && getEnvAdminPassword().length > 0) {
    res.status(409).json({
      error:
        'Le mot de passe Admin est protégé par le secret serveur ADMIN_PASSWORD. En mode DÉMO (code affiché à l’écran), il ne peut pas être remplacé pour des raisons de sécurité. Modifiez ADMIN_PASSWORD dans Paramètres → Secrets.',
    });
    return;
  }

  const otpCode = String(crypto.randomInt(100000, 1000000));
  const salt = crypto.randomBytes(16).toString('hex');
  const resetId = crypto.randomBytes(24).toString('hex');
  const channel: 'email' | 'phone' = isEmailInput ? 'email' : 'phone';

  resetChallenges.set(resetId, {
    resetId,
    accountType,
    employeeId,
    accountLabel,
    channel,
    salt,
    otpHashHex: sha256SaltedHex(salt, otpCode),
    attempts: 0,
    expiresAt: Date.now() + RESET_OTP_TTL_MS,
  });

  appendServerSecurityLog(
    accountLabel,
    accountType === 'admin' ? 'owner' : matchedEmployee?.role || 'commercial',
    'Demande réinitialisation',
    `Code de confirmation généré via ${channel === 'email' ? 'Email' : 'Téléphone'}`
  );
  serverStore.version += 1;
  saveStore(serverStore);

  const demoMode = isResetDemoMode();
  res.json({
    ok: true,
    resetId,
    accountType,
    accountLabel,
    channel,
    demoMode,
    ...(demoMode ? { demoCode: otpCode } : {}),
    message: 'Un code de confirmation a été envoyé à ton Email / Téléphone',
  });
});

app.post('/api/auth/reset/verify', (req, res) => {
  cleanupExpiredResets();
  const { resetId, code } = req.body as {
    resetId?: unknown;
    code?: unknown;
  };

  if (typeof resetId !== 'string' || typeof code !== 'string') {
    res.status(400).json({ error: 'Code de confirmation requis.' });
    return;
  }

  const cleanCode = code.trim();
  if (!/^\d{6}$/.test(cleanCode)) {
    res.status(400).json({ error: 'Le code de confirmation doit contenir 6 chiffres.' });
    return;
  }

  const challenge = resetChallenges.get(resetId);
  if (!challenge || challenge.expiresAt < Date.now()) {
    if (challenge) resetChallenges.delete(resetId);
    res.status(400).json({ error: 'Demande expirée. Veuillez recommencer.' });
    return;
  }

  if (challenge.attempts >= RESET_MAX_ATTEMPTS) {
    resetChallenges.delete(resetId);
    res.status(429).json({ error: 'Trop de tentatives. Demandez un nouveau code.' });
    return;
  }

  const valid = verifySaltedSha256(cleanCode, challenge.salt, challenge.otpHashHex);
  if (!valid) {
    challenge.attempts += 1;
    if (challenge.attempts >= RESET_MAX_ATTEMPTS) {
      resetChallenges.delete(resetId);
      res.status(429).json({ error: 'Trop de tentatives. Demandez un nouveau code.' });
      return;
    }
    res.status(401).json({ error: 'Code de confirmation incorrect.' });
    return;
  }

  resetChallenges.delete(resetId);
  const token = crypto.randomBytes(32).toString('hex');
  resetTokens.set(token, {
    token,
    accountType: challenge.accountType,
    employeeId: challenge.employeeId,
    accountLabel: challenge.accountLabel,
    expiresAt: Date.now() + RESET_TOKEN_TTL_MS,
  });

  res.json({
    ok: true,
    resetToken: token,
    accountType: challenge.accountType,
    accountLabel: challenge.accountLabel,
  });
});

app.post('/api/auth/reset/confirm', (req, res) => {
  cleanupExpiredResets();
  const { resetToken, newCode, confirmNewCode } = req.body as {
    resetToken?: unknown;
    newCode?: unknown;
    confirmNewCode?: unknown;
  };

  if (typeof resetToken !== 'string' || typeof newCode !== 'string' || typeof confirmNewCode !== 'string') {
    res.status(400).json({ error: 'Tous les champs sont requis.' });
    return;
  }

  if (newCode !== confirmNewCode) {
    res.status(400).json({ error: 'Les codes ne correspondent pas' });
    return;
  }

  const entry = resetTokens.get(resetToken);
  if (!entry || entry.expiresAt < Date.now()) {
    if (entry) resetTokens.delete(resetToken);
    res.status(400).json({ error: 'Session de réinitialisation expirée. Veuillez recommencer.' });
    return;
  }

  if (entry.accountType === 'admin') {
    if (getEnvAdminPassword().length > 0) {
      resetTokens.delete(resetToken);
      res.status(409).json({
        error: 'Le mot de passe Admin est géré par la variable serveur ADMIN_PASSWORD.',
      });
      return;
    }
    if (newCode.length < 6 || newCode.length > 128) {
      res.status(400).json({ error: 'Le nouveau mot de passe Admin doit contenir au moins 6 caractères.' });
      return;
    }

    const { salt, hash } = hashPassword(newCode);
    serverStore.adminAuth = {
      email: ADMIN_EMAIL,
      salt,
      passwordHash: hash,
      configuredAt: new Date().toISOString(),
    };
    revokeAdminSessions();
    resetTokens.delete(resetToken);

    appendServerSecurityLog(
      'Admin STE BELHAJ SUD',
      'owner',
      'Changement mot de passe Admin',
      'Mot de passe Admin modifié via vérification Email/Téléphone.'
    );
    serverStore.version += 1;
    saveStore(serverStore);

    res.json({
      ok: true,
      accountType: 'admin',
      message: 'Ton code a été changé avec succès, connecte-toi avec le nouveau code',
    });
    return;
  }

  // Employee code reset
  const empIdx = serverStore.employees.findIndex((e) => e.id === entry.employeeId);
  if (empIdx === -1) {
    resetTokens.delete(resetToken);
    res.status(404).json({ error: 'Compte employé introuvable ou supprimé.' });
    return;
  }

  const cleanCode = newCode.trim().toUpperCase();
  if (cleanCode.length < 2 || cleanCode.length > 32) {
    res.status(400).json({ error: 'Le nouveau code doit contenir entre 2 et 32 caractères.' });
    return;
  }

  const duplicate =
    serverStore.employees.some(
      (e) => e.id !== entry.employeeId && e.code.trim().toUpperCase() === cleanCode
    ) || serverStore.ownerAccess.pin.trim().toUpperCase() === cleanCode;
  if (duplicate) {
    res.status(409).json({ error: `Le code ${cleanCode} est déjà utilisé.` });
    return;
  }

  const empMatch = cleanCode.match(/^EMP-(\d+)$/i);
  if (empMatch) {
    const num = Number(empMatch[1]);
    if (Number.isFinite(num) && num >= serverStore.nextEmployeeSeq) {
      serverStore.nextEmployeeSeq = num + 1;
    }
  }

  const target = serverStore.employees[empIdx];
  const updated: EmployeeAccessRecord = {
    ...target,
    code: cleanCode,
  };
  serverStore.employees = serverStore.employees.map((e) => (e.id === target.id ? updated : e));
  revokeEmployeeSessions(target.id);
  resetTokens.delete(resetToken);

  appendServerSecurityLog(
    `${updated.name} (${updated.code})`,
    updated.role,
    'Changement code Employé',
    'Code modifié par l’employé via vérification Email/Téléphone.'
  );
  serverStore.version += 1;
  saveStore(serverStore);

  res.json({
    ok: true,
    accountType: 'employee',
    updatedCode: updated.code,
    message: 'Ton code a été changé avec succès, connecte-toi avec le nouveau code',
  });
});

// ---------------- EMPLOYEE ACCESS MANAGEMENT (ADMIN ONLY) ----------------

app.get('/api/employees', requireAdmin, (_req, res) => {
  res.json({
    ownerAccess: serverStore.ownerAccess,
    employees: serverStore.employees,
    nextCode: formatEmployeeCode(serverStore.nextEmployeeSeq),
  });
});

app.put('/api/owner-access', requireAdmin, (req: AuthedRequest, res) => {
  const { name, email, pin, phone, roleLabel } = req.body as {
    name?: unknown;
    email?: unknown;
    pin?: unknown;
    phone?: unknown;
    roleLabel?: unknown;
  };

  if (typeof name !== 'string' || name.trim().length < 2 || name.trim().length > 100) {
    res.status(400).json({ error: 'Le nom est requis (2 à 100 caractères).' });
    return;
  }

  const cleanEmail =
    typeof email === 'string' && email.trim().length > 0 ? email.trim().toLowerCase() : ADMIN_EMAIL;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    res.status(400).json({ error: 'Format d’email invalide.' });
    return;
  }
  const dupEmail = serverStore.employees.some(
    (e) => e.email && e.email.trim().toLowerCase() === cleanEmail
  );
  if (dupEmail) {
    res.status(409).json({ error: 'Cet email est déjà attribué à un employé.' });
    return;
  }

  const cleanPin = typeof pin === 'string' ? pin.trim().toUpperCase() : '';
  if (cleanPin.length < 2 || cleanPin.length > 32) {
    res.status(400).json({ error: 'Le code PIN doit contenir entre 2 et 32 caractères.' });
    return;
  }
  const dupCode = serverStore.employees.some((e) => e.code.trim().toUpperCase() === cleanPin);
  if (dupCode) {
    res.status(409).json({ error: `Le code ${cleanPin} est déjà utilisé par un employé.` });
    return;
  }

  serverStore.ownerAccess = {
    name: name.trim(),
    email: cleanEmail,
    pin: cleanPin,
    phone:
      typeof phone === 'string' && phone.trim().length > 0
        ? phone.trim().slice(0, 32)
        : serverStore.ownerAccess.phone || DEFAULT_ADMIN_PHONE,
    roleLabel:
      typeof roleLabel === 'string' && roleLabel.trim().length > 0
        ? roleLabel.trim().slice(0, 60)
        : serverStore.ownerAccess.roleLabel || 'Propriétaire',
  };

  appendServerSecurityLog(
    req.session?.name || 'Admin',
    'owner',
    'Modification Rôle Propriétaire',
    `${serverStore.ownerAccess.name} — ${serverStore.ownerAccess.email} (Code mis à jour)`
  );
  serverStore.version += 1;
  saveStore(serverStore);

  res.json({
    ok: true,
    ownerAccess: serverStore.ownerAccess,
    employees: serverStore.employees,
    version: serverStore.version,
  });
});

app.post('/api/employees', requireAdmin, (req: AuthedRequest, res) => {
  const { name, email, code: rawCode, phone, role } = req.body as {
    name?: unknown;
    email?: unknown;
    code?: unknown;
    phone?: unknown;
    role?: unknown;
  };

  if (typeof name !== 'string' || name.trim().length < 2 || name.trim().length > 100) {
    res.status(400).json({ error: 'Le nom de l’employé est requis (2 à 100 caractères).' });
    return;
  }

  const cleanEmail = typeof email === 'string' && email.trim().length > 0 ? email.trim().toLowerCase() : undefined;
  if (cleanEmail) {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      res.status(400).json({ error: 'Format d’email invalide.' });
      return;
    }
    if (cleanEmail === ADMIN_EMAIL) {
      res.status(400).json({ error: 'Cet email est réservé à l’Admin.' });
      return;
    }
    const dup = serverStore.employees.some(
      (e) => e.email && e.email.trim().toLowerCase() === cleanEmail
    );
    if (dup) {
      res.status(409).json({ error: 'Cet email est déjà attribué à un autre employé.' });
      return;
    }
  }

  const suppliedCode = typeof rawCode === 'string' ? rawCode.trim().toUpperCase() : '';
  let finalCode = suppliedCode;
  if (finalCode) {
    if (finalCode.length < 2 || finalCode.length > 32) {
      res.status(400).json({ error: 'Le code employé doit contenir entre 2 et 32 caractères.' });
      return;
    }
    const dupCode =
      serverStore.employees.some((e) => e.code.trim().toUpperCase() === finalCode) ||
      serverStore.ownerAccess.pin.trim().toUpperCase() === finalCode;
    if (dupCode) {
      res.status(409).json({ error: `Le code ${finalCode} est déjà utilisé.` });
      return;
    }
  } else {
    finalCode = formatEmployeeCode(serverStore.nextEmployeeSeq);
  }

  const empMatch = finalCode.match(/^EMP-(\d+)$/i);
  if (empMatch) {
    const num = Number(empMatch[1]);
    if (Number.isFinite(num) && num >= serverStore.nextEmployeeSeq) {
      serverStore.nextEmployeeSeq = num + 1;
    }
  } else {
    serverStore.nextEmployeeSeq += 1;
  }

  const cleanPhone = typeof phone === 'string' && phone.trim().length > 0 ? phone.trim().slice(0, 32) : undefined;
  const chosenRole: EmployeeAccessRecord['role'] =
    typeof role === 'string' && ALLOWED_EMPLOYEE_ROLES.has(role as EmployeeAccessRecord['role'])
      ? (role as EmployeeAccessRecord['role'])
      : 'commercial';

  const record: EmployeeAccessRecord = {
    id: `ec-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
    name: name.trim(),
    code: finalCode,
    email: cleanEmail,
    phone: cleanPhone,
    role: chosenRole,
    createdAt: new Date().toISOString(),
    createdBy: req.session?.name || ADMIN_EMAIL,
  };

  serverStore.employees = [record, ...serverStore.employees];
  appendServerSecurityLog(
    req.session?.name || 'Admin',
    'owner',
    'Création Code Employé',
    `${record.name} — ${record.code}${record.email ? ` (${record.email})` : ''}`
  );
  serverStore.version += 1;
  saveStore(serverStore);

  res.status(201).json({
    employee: record,
    employees: serverStore.employees,
    nextCode: formatEmployeeCode(serverStore.nextEmployeeSeq),
    version: serverStore.version,
  });
});

app.put('/api/employees/:id', requireAdmin, (req: AuthedRequest, res) => {
  const id = String(req.params.id || '').trim();
  const idx = serverStore.employees.findIndex((e) => e.id === id);
  if (idx === -1) {
    res.status(404).json({ error: 'Employé introuvable.' });
    return;
  }

  const current = serverStore.employees[idx];
  const { name, email, code: rawCode, phone, role } = req.body as {
    name?: unknown;
    email?: unknown;
    code?: unknown;
    phone?: unknown;
    role?: unknown;
  };

  if (typeof name !== 'string' || name.trim().length < 2 || name.trim().length > 100) {
    res.status(400).json({ error: 'Le nom de l’employé est requis (2 à 100 caractères).' });
    return;
  }

  const cleanEmail =
    typeof email === 'string' && email.trim().length > 0 ? email.trim().toLowerCase() : undefined;
  if (cleanEmail) {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      res.status(400).json({ error: 'Format d’email invalide.' });
      return;
    }
    if (cleanEmail === ADMIN_EMAIL || cleanEmail === serverStore.ownerAccess.email.trim().toLowerCase()) {
      res.status(400).json({ error: 'Cet email est réservé à l’Admin.' });
      return;
    }
    const dupEmail = serverStore.employees.some(
      (e) => e.id !== id && e.email && e.email.trim().toLowerCase() === cleanEmail
    );
    if (dupEmail) {
      res.status(409).json({ error: 'Cet email est déjà attribué à un autre employé.' });
      return;
    }
  }

  const cleanCode = typeof rawCode === 'string' ? rawCode.trim().toUpperCase() : '';
  if (cleanCode.length < 2 || cleanCode.length > 32) {
    res.status(400).json({ error: 'Le code employé est requis (2 à 32 caractères).' });
    return;
  }
  const dupCode =
    serverStore.employees.some(
      (e) => e.id !== id && e.code.trim().toUpperCase() === cleanCode
    ) || serverStore.ownerAccess.pin.trim().toUpperCase() === cleanCode;
  if (dupCode) {
    res.status(409).json({ error: `Le code ${cleanCode} est déjà utilisé.` });
    return;
  }

  const empMatch = cleanCode.match(/^EMP-(\d+)$/i);
  if (empMatch) {
    const num = Number(empMatch[1]);
    if (Number.isFinite(num) && num >= serverStore.nextEmployeeSeq) {
      serverStore.nextEmployeeSeq = num + 1;
    }
  }

  const cleanPhone =
    typeof phone === 'string' && phone.trim().length > 0 ? phone.trim().slice(0, 32) : current.phone;
  const chosenRole: EmployeeAccessRecord['role'] =
    typeof role === 'string' && ALLOWED_EMPLOYEE_ROLES.has(role as EmployeeAccessRecord['role'])
      ? (role as EmployeeAccessRecord['role'])
      : current.role;

  const credentialsChanged =
    current.code.trim().toUpperCase() !== cleanCode ||
    (current.email || '').trim().toLowerCase() !== (cleanEmail || '');

  const updated: EmployeeAccessRecord = {
    ...current,
    name: name.trim(),
    email: cleanEmail,
    code: cleanCode,
    phone: cleanPhone,
    role: chosenRole,
  };

  serverStore.employees = serverStore.employees.map((e) => (e.id === id ? updated : e));
  // Immediately invalidate active sessions if email or code was changed
  if (credentialsChanged) {
    revokeEmployeeSessions(id);
  }

  appendServerSecurityLog(
    req.session?.name || 'Admin',
    'owner',
    'Modification Accès Employé',
    `${updated.name} — ${updated.code}${updated.email ? ` (${updated.email})` : ''}`
  );
  serverStore.version += 1;
  saveStore(serverStore);

  res.json({
    employee: updated,
    employees: serverStore.employees,
    nextCode: formatEmployeeCode(serverStore.nextEmployeeSeq),
    version: serverStore.version,
  });
});

app.delete('/api/employees/:id', requireAdmin, (req: AuthedRequest, res) => {
  const id = String(req.params.id || '').trim();
  const target = serverStore.employees.find((e) => e.id === id);
  if (!target) {
    res.status(404).json({ error: 'Code employé introuvable.' });
    return;
  }

  serverStore.employees = serverStore.employees.filter((e) => e.id !== id);
  revokeEmployeeSessions(id);
  appendServerSecurityLog(
    req.session?.name || 'Admin',
    'owner',
    'Suppression Code Employé',
    `${target.name} (${target.code}) révoqué immédiatement`
  );
  serverStore.version += 1;
  saveStore(serverStore);

  res.json({
    ok: true,
    employees: serverStore.employees,
    nextCode: formatEmployeeCode(serverStore.nextEmployeeSeq),
    version: serverStore.version,
  });
});

// ---------------- SHARED STATE SYNC ----------------

app.get('/api/sync/state', requireAuth, (req: AuthedRequest, res) => {
  const sinceRaw = req.query.sinceVersion;
  const sinceVersion = typeof sinceRaw === 'string' ? Number(sinceRaw) : NaN;
  if (Number.isFinite(sinceVersion) && sinceVersion === serverStore.version) {
    res.json({ unchanged: true, version: serverStore.version });
    return;
  }

  const session = req.session!;
  res.json({
    unchanged: false,
    version: serverStore.version,
    state: serverStore.sharedState,
    ...(session.isAdmin
      ? {
          ownerAccess: serverStore.ownerAccess,
          employees: serverStore.employees,
          nextCode: formatEmployeeCode(serverStore.nextEmployeeSeq),
        }
      : {}),
  });
});

app.post('/api/sync/patch', requireAuth, (req: AuthedRequest, res) => {
  const session = req.session!;
  const body = req.body as { patch?: unknown };
  if (!body || typeof body !== 'object' || !body.patch || typeof body.patch !== 'object' || Array.isArray(body.patch)) {
    res.status(400).json({ error: 'Format de synchronisation invalide.' });
    return;
  }

  const patch = body.patch as Record<string, unknown>;
  let changed = false;

  for (const [key, value] of Object.entries(patch)) {
    if (FORBIDDEN_KEYS.has(key) || !ALL_SYNC_KEYS.has(key)) continue;
    if (!session.isAdmin && !SHARED_EMPLOYEE_MUTABLE_KEYS.has(key)) {
      // Silently ignore admin-only keys when submitted by an employee
      continue;
    }
    if (key === 'settings' || key === 'taskPermissions') {
      if (value && typeof value === 'object' && !Array.isArray(value)) {
        serverStore.sharedState[key] = value;
        changed = true;
      }
    } else if (Array.isArray(value)) {
      serverStore.sharedState[key] = value;
      changed = true;
    }
  }

  if (changed) {
    serverStore.version += 1;
    saveStore(serverStore);
  }

  res.json({
    ok: true,
    version: serverStore.version,
  });
});

// ---------------- AI ENDPOINTS (AUTH PROTECTED) ----------------

const getGeminiClient = () => {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
};

app.post('/api/ai/assistant', requireAuth, async (req, res) => {
  try {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'GEMINI_API_KEY non configurée. Veuillez ajouter la clé dans Settings > Secrets.',
      });
      return;
    }

    const { prompt, context, history } = req.body as {
      prompt?: string;
      context?: Record<string, unknown>;
      history?: Array<{ role: 'user' | 'assistant'; text: string }>;
    };

    if (!prompt || typeof prompt !== 'string') {
      res.status(400).json({ error: 'Prompt manquant.' });
      return;
    }

    const systemInstruction = `Tu es "المساعد الذكي STE BELHAJ SUD", l'assistant IA intégré de la société STE BELHAJ SUD (huiles moteur & lubrifiants à Agadir/Marrakech, Maroc, devise: DH / درهم).

RÈGLE 1 — DÉTECTION AUTOMATIQUE DE LA LANGUE :
Réponds TOUJOURS exactement dans la MÊME langue que la dernière question de l'utilisateur (ignore la langue de l'interface) :
- Si la question est en Darija marocaine → réponds en Darija marocaine naturelle, claire et respectueuse.
- Si la question est en Arabe standard (فصحى) → réponds en Arabe clair et professionnel.
- Si la question est en Français → réponds en Français clair et professionnel.
- Si la question est en Anglais → réponds en Anglais clair et professionnel.

RÈGLE 2 — DONNÉES RÉELLES UNIQUEMENT (ZÉRO INVENTION) :
- Base TOUTES tes réponses STRICTEMENT sur les données JSON réelles fournies ci-dessous.
- N'INVENTE JAMAIS un chiffre, un produit, un client ou une facture.

RÈGLE 3 — STYLE :
- Sois concis, précis, clair et utile.`;

    const recentHistory = Array.isArray(history)
      ? history
          .slice(-8)
          .map((m) => `${m.role === 'user' ? 'Utilisateur' : 'Assistant'}: ${String(m.text || '').slice(0, 600)}`)
          .join('\n')
      : '';

    const inputText = `${recentHistory ? `Historique récent:\n${recentHistory}\n\n` : ''}Question actuelle de l'utilisateur: ${prompt.slice(0, 1500)}

Données réelles STE BELHAJ SUD (JSON):
${JSON.stringify(context ?? {}).slice(0, 48000)}`;

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      input: inputText,
      system_instruction: systemInstruction,
      store: false,
      generation_config: {
        thinking_level: 'low',
      },
    });

    res.json({
      text: interaction.output_text || 'Aucune réponse générée.',
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Erreur lors de la requête AI.';
    console.error('AI assistant error:', error);
    res.status(500).json({ error: message });
  }
});

app.post('/api/ai/daily-summary', requireAuth, async (req, res) => {
  try {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'GEMINI_API_KEY non configurée. Veuillez ajouter la clé dans Settings > Secrets.',
      });
      return;
    }

    const { context, language } = req.body as {
      context?: Record<string, unknown>;
      language?: string;
    };

    const summaryLangInstructions: Record<string, string> = {
      darija: 'كتب ملخص صوتي يومي ف 4 جمل قصيرة وطبيعية بالدارجة المغربية (ماشي الفصحى).',
      tzm: 'Aru anqqis assan s 4 tifyar s Tmaziɣt (ⵜⴰⵎⴰⵣⵉⵖⵜ).',
      ar: 'اكتب ملخصًا صوتيًا يوميًا في 4 جمل قصيرة وطبيعية باللغة العربية.',
      en: 'Write a daily spoken summary in 4 short, natural English sentences.',
      fr: 'Rédige un résumé vocal du jour en 4 phrases courtes et naturelles en français (prêt à être lu à voix haute).',
    };
    const langInstruction = summaryLangInstructions[language || 'darija'] || summaryLangInstructions.darija;

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      input: `Génère le résumé vocal quotidien STE BELHAJ SUD à partir de ces chiffres:\n${JSON.stringify(context ?? {}).slice(0, 10000)}`,
      system_instruction: `Tu es le conseiller vocal STE BELHAJ SUD Agadir. ${langInstruction} N'utilise pas de markdown, d'astérisques ni d'emojis.`,
      store: false,
      generation_config: {
        thinking_level: 'low',
      },
    });

    res.json({
      script: interaction.output_text || '',
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Erreur lors du résumé vocal.';
    console.error('AI summary error:', error);
    res.status(500).json({ error: message });
  }
});

app.post('/api/ai/parse-datasheet', requireAuth, async (req, res) => {
  try {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'GEMINI_API_KEY non configurée. Veuillez ajouter la clé dans Settings > Secrets.',
      });
      return;
    }

    const { fileDataBase64, mimeType, fileName } = req.body as {
      fileDataBase64?: string;
      mimeType?: string;
      fileName?: string;
    };

    if (!fileDataBase64 || !mimeType) {
      res.status(400).json({ error: 'Fichier manquant ou format invalide.' });
      return;
    }

    const isPdf = mimeType === 'application/pdf';
    const isImage = mimeType.startsWith('image/');
    if (!isPdf && !isImage) {
      res.status(400).json({ error: 'Format non supporté. Utilisez un fichier PDF ou une image.' });
      return;
    }

    const cleanBase64 = fileDataBase64.includes(',') ? fileDataBase64.split(',')[1] : fileDataBase64;
    const blockType = isPdf ? 'document' : 'image';

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      input: [
        {
          type: blockType,
          mime_type: mimeType,
          data: cleanBase64,
        },
        {
          type: 'text',
          text: `Analyse cette fiche technique ou photo de produit lubrifiant (${fileName || 'fiche'}) et extrais toutes les informations produit exactes en français.`,
        },
      ],
      system_instruction:
        'Tu es un expert technique en lubrifiants automobiles et industriels. Extrais fidèlement les informations de la fiche technique sans inventer de code-barres inexistant.',
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            name: { type: 'string' },
            brand: { type: 'string' },
            category: { type: 'string' },
            subCategory: { type: 'string' },
            oilType: { type: 'string' },
            viscosityGrade: { type: 'string' },
            normes: { type: 'array', items: { type: 'string' } },
            packs: { type: 'array', items: { type: 'string' } },
            compatibility: { type: 'array', items: { type: 'string' } },
            description: { type: 'string' },
            barcode: { type: 'string' },
            size: { type: 'string' },
            unit: { type: 'string' },
          },
          required: ['name'],
        },
      },
      generation_config: {
        thinking_level: 'low',
      },
    });

    const rawText = interaction.output_text?.trim() || '{}';
    let parsed: Record<string, unknown> = {};
    try {
      parsed = JSON.parse(rawText);
    } catch {
      parsed = {};
    }

    res.json({ extracted: parsed });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Erreur lors de l’analyse de la fiche technique.';
    console.error('Datasheet parse error:', error);
    res.status(500).json({ error: message });
  }
});

const isProd = process.env.NODE_ENV === 'production';

async function startServer() {
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.use((req, res, next) => {
        if (req.method !== 'GET' || req.path.startsWith('/api/')) {
          next();
          return;
        }
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  const port = Number(process.env.PORT || 3000);
  app.listen(port, '0.0.0.0', () => {
    console.log(`MOTORXIA server listening on http://localhost:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start MOTORXIA server:', err);
  process.exit(1);
});
