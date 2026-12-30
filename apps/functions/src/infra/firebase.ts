import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { FieldValue, getFirestore } from 'firebase-admin/firestore';

const app = getApps().length > 0 ? getApp() : initializeApp();

export const auth = getAuth(app);
export const db = getFirestore(app);
try {
  db.settings({ ignoreUndefinedProperties: true });
} catch {
  // Ignore if Firestore settings were already initialized in this process
}
export { FieldValue };
