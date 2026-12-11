import { initializeApp } from 'firebase/app';
import { getAnalytics, isSupported as isAnalyticsSupported } from 'firebase/analytics';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
import { getDatabase } from 'firebase/database';
import {
  doc,
  Firestore,
  getDocFromServer,
  getFirestore,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
} from 'firebase/firestore';
import { getStorage } from 'firebase/storage';
import firebaseConfig from '../firebase-applet-config.json';

const resolvedConfig = {
  ...firebaseConfig,
  apiKey: firebaseConfig.apiKey || 'AIzaSyCCMWicyRcSodxr4bjpePTnq1ANEcQMTvc',
  authDomain: firebaseConfig.authDomain || 'focusx-6ff09.firebaseapp.com',
  databaseURL: 'https://focusx-6ff09-default-rtdb.firebaseio.com',
  projectId: firebaseConfig.projectId || 'focusx-6ff09',
  storageBucket: firebaseConfig.storageBucket || 'focusx-6ff09.firebasestorage.app',
  messagingSenderId: firebaseConfig.messagingSenderId || '833069090399',
  appId: firebaseConfig.appId || '1:833069090399:web:9e6e409bd110c72a307dea',
  measurementId: firebaseConfig.measurementId || 'G-YJSDRS36HX',
};

export const app = initializeApp(resolvedConfig);

function createFastFirestore(): Firestore {
  try {
    return initializeFirestore(
      app,
      {
        localCache: persistentLocalCache({
          tabManager: persistentMultipleTabManager(),
        }),
      },
      firebaseConfig.firestoreDatabaseId
    );
  } catch {
    return getFirestore(app, firebaseConfig.firestoreDatabaseId);
  }
}

export const db = createFastFirestore();
export const rtdb = getDatabase(app, resolvedConfig.databaseURL);
export const storage = getStorage(app, `gs://${resolvedConfig.storageBucket}`);
export const auth = getAuth(app);

// Keep GoogleAuthProvider lean (no forced account-chooser detour for single-session returning users)
export const googleProvider = new GoogleAuthProvider();
googleProvider.addScope('profile');
googleProvider.addScope('email');

// Defer optional Analytics & startup connection probe so they never block auth or initial data fetches
if (typeof window !== 'undefined') {
  const runDeferredInit = () => {
    isAnalyticsSupported()
      .then((supported) => {
        if (supported && resolvedConfig.measurementId) {
          getAnalytics(app);
        }
      })
      .catch(() => {
        // Analytics is optional and may be blocked in restricted environments
      });

    getDocFromServer(doc(db, 'test', 'connection')).catch((error) => {
      if (error instanceof Error && error.message.includes('the client is offline')) {
        console.error('Please check your database connection configuration.');
      }
    });
  };

  const idleCb = (
    window as unknown as {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => void;
    }
  ).requestIdleCallback;
  if (typeof idleCb === 'function') {
    idleCb(runDeferredInit, { timeout: 2500 });
  } else {
    globalThis.setTimeout(runDeferredInit, 1200);
  }
}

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
