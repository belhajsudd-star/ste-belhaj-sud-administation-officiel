import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  limit,
  query,
  setDoc,
  where,
} from 'firebase/firestore';
import { auth, db } from '../../firebase';
import { EmployeeAccess, OwnerAccess } from '../types';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

const sanitizeDocSegment = (raw: string): string => {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 48);
  return cleaned || 'role';
};

export interface FirestoreRoleDoc {
  ownerUid: string;
  roleId: string;
  name: string;
  employeeName?: string;
  email?: string;
  pin: string;
  description?: string;
  isOwner: boolean;
  updatedAt: string;
}

export interface FirestoreUserDoc {
  ownerUid: string;
  userId: string;
  name: string;
  email?: string;
  phone?: string;
  role: string;
  roleLabel?: string;
  pin: string;
  updatedAt: string;
}

let connectionTested = false;

export async function testFirestoreConnection(): Promise<void> {
  if (connectionTested) return;
  connectionTested = true;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

export async function saveOwnerAccessToFirestore(owner: OwnerAccess): Promise<boolean> {
  const uid = auth.currentUser?.uid;
  if (!uid) return false;
  const nowIso = new Date().toISOString();
  const userPath = `users/${uid}`;
  const roleDocId = `${sanitizeDocSegment(uid)}_owner`;
  const rolePath = `roles/${roleDocId}`;

  const userPayload: FirestoreUserDoc = {
    ownerUid: uid,
    userId: uid,
    name: owner.name.slice(0, 100) || 'Admin STE BELHAJ SUD',
    email: (owner.email || '').slice(0, 160),
    phone: (owner.phone || '').slice(0, 40),
    role: 'owner',
    roleLabel: (owner.roleLabel || 'Propriétaire').slice(0, 80),
    pin: owner.pin.slice(0, 32),
    updatedAt: nowIso,
  };

  const rolePayload: FirestoreRoleDoc = {
    ownerUid: uid,
    roleId: 'owner',
    name: (owner.roleLabel || 'Propriétaire').slice(0, 80),
    employeeName: owner.name.slice(0, 100) || 'Admin STE BELHAJ SUD',
    email: (owner.email || '').trim().toLowerCase().slice(0, 160),
    pin: owner.pin.slice(0, 32),
    description: 'Rôle Propriétaire / Admin principal.',
    isOwner: true,
    updatedAt: nowIso,
  };

  try {
    await setDoc(doc(db, 'users', uid), userPayload);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, userPath);
  }

  try {
    await setDoc(doc(db, 'roles', roleDocId), rolePayload);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, rolePath);
  }

  return true;
}

export async function saveEmployeeRoleToFirestore(
  emp: EmployeeAccess,
  roleLabel?: string,
  roleIdOverride?: string
): Promise<boolean> {
  const uid = auth.currentUser?.uid;
  if (!uid) return false;
  const safeRoleId = sanitizeDocSegment(roleIdOverride || emp.id || emp.role);
  const roleDocId = `${sanitizeDocSegment(uid)}_${safeRoleId}`;
  const rolePath = `roles/${roleDocId}`;

  const rolePayload: FirestoreRoleDoc = {
    ownerUid: uid,
    roleId: safeRoleId,
    name: (roleLabel || emp.name || emp.role).slice(0, 80),
    employeeName: (emp.name || '').slice(0, 100),
    email: (emp.email || '').trim().toLowerCase().slice(0, 160),
    pin: emp.code.slice(0, 32),
    description: `Rôle ${emp.role}`,
    isOwner: false,
    updatedAt: new Date().toISOString(),
  };

  try {
    await setDoc(doc(db, 'roles', roleDocId), rolePayload);
    return true;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, rolePath);
  }
}

export async function deleteEmployeeRoleFromFirestore(empId: string): Promise<boolean> {
  const uid = auth.currentUser?.uid;
  if (!uid) return false;
  const safeRoleId = sanitizeDocSegment(empId);
  const roleDocId = `${sanitizeDocSegment(uid)}_${safeRoleId}`;
  const rolePath = `roles/${roleDocId}`;

  try {
    await deleteDoc(doc(db, 'roles', roleDocId));
    return true;
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, rolePath);
  }
}

export async function loadOwnerAccessFromFirestore(): Promise<OwnerAccess | null> {
  const uid = auth.currentUser?.uid;
  if (!uid) return null;
  const userPath = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (!snap.exists()) return null;
    const data = snap.data() as Partial<FirestoreUserDoc>;
    if (typeof data.pin !== 'string' || !data.pin.trim()) return null;
    return {
      name: typeof data.name === 'string' && data.name.trim() ? data.name.trim() : 'Admin STE BELHAJ SUD',
      email: typeof data.email === 'string' ? data.email.trim() : '',
      pin: data.pin.trim(),
      phone: typeof data.phone === 'string' ? data.phone.trim() : undefined,
      roleLabel: typeof data.roleLabel === 'string' && data.roleLabel.trim() ? data.roleLabel.trim() : 'Propriétaire',
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, userPath);
  }
}

export async function loadRolesFromFirestore(): Promise<FirestoreRoleDoc[]> {
  const uid = auth.currentUser?.uid;
  if (!uid) return [];
  const path = 'roles';
  try {
    const q = query(collection(db, path), where('ownerUid', '==', uid), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as FirestoreRoleDoc);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}
