import { db } from '../infra/firebase.js';

export interface ExpirablePlan {
  expiresAt: string;
}

export const PlanRepository = {
  async delete(uid: string, planId: string): Promise<void> {
    await db.doc(`users/${uid}/curationPlans/${planId}`).delete();
  },

  async get<T extends ExpirablePlan>(uid: string, planId: string): Promise<null | T> {
    const docRef = db.doc(`users/${uid}/curationPlans/${planId}`);
    const snap = await docRef.get();
    if (!snap.exists) return null;

    const data = snap.data() as T;
    if (!data?.expiresAt || new Date(data.expiresAt).getTime() <= Date.now()) {
      await docRef.delete();
      return null;
    }

    return data;
  },

  async save<T extends ExpirablePlan>(uid: string, planId: string, plan: T): Promise<void> {
    await db.doc(`users/${uid}/curationPlans/${planId}`).set(plan);
  }
};
