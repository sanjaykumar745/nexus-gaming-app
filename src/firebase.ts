import {
  ADMIN_UID as CONFIG_ADMIN_UID,
  app,
  auth,
  database,
  firebaseConfig,
  googleProvider,
} from './firebase-config.js';

export { app, auth, database, firebaseConfig, googleProvider };

const ENV_ADMIN_UID = (import.meta.env.VITE_ADMIN_UID as string | undefined)?.trim();
export const ADMIN_UID =
  ENV_ADMIN_UID && ENV_ADMIN_UID.length > 0 ? ENV_ADMIN_UID : CONFIG_ADMIN_UID;

export function isAdminUidConfigured(): boolean {
  return Boolean(ADMIN_UID && ADMIN_UID.trim().length > 0);
}

export function isVerifiedAdminUid(uid?: string | null): boolean {
  return Boolean(uid && isAdminUidConfigured() && uid === ADMIN_UID);
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface DatabaseErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
  };
}

export function buildDatabaseErrorInfo(
  error: unknown,
  operationType: OperationType,
  path: string | null
): DatabaseErrorInfo {
  return {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
    },
    operationType,
    path,
  };
}
