import { type FirebaseApp, getApp, getApps, initializeApp } from 'firebase/app';
import { type Auth, getAuth } from 'firebase/auth';
import { type Firestore, getFirestore } from 'firebase/firestore';
import { type Functions, getFunctions } from 'firebase/functions';

const isTestEnv = import.meta.env.MODE === 'test';

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || (isTestEnv ? 'test-api-key' : ''),
  appId: import.meta.env.VITE_FIREBASE_APP_ID || (isTestEnv ? '1:000000000000:web:test' : ''),
  authDomain:
    import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || (isTestEnv ? 'test.firebaseapp.com' : ''),
  messagingSenderId:
    import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || (isTestEnv ? '000000000000' : ''),
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || (isTestEnv ? 'test-project' : ''),
  storageBucket:
    import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || (isTestEnv ? 'test.appspot.com' : '')
};

export const isFirebaseConfigured = Boolean(
  import.meta.env.VITE_FIREBASE_API_KEY && import.meta.env.VITE_FIREBASE_PROJECT_ID
);

export const app: FirebaseApp = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
export const auth: Auth = getAuth(app);
export const db: Firestore = getFirestore(app);
export const functions: Functions = getFunctions(app, 'us-central1');
