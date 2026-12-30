import { ActivityRun, ActivityRunSchema, CurationDiff } from '@smart-spotify-curator/shared';

import { db } from '../infra/firebase.js';

export const RunRepository = {
  async complete(uid: string, runId: string, diff: CurationDiff): Promise<void> {
    await db.doc(`users/${uid}/runs/${runId}`).update({
      completedAt: new Date().toISOString(),
      diff,
      progress: 100,
      state: 'completed',
      step: 'Done'
    });
  },

  async create(uid: string, run: ActivityRun): Promise<void> {
    const validated = ActivityRunSchema.parse(run);
    await db.doc(`users/${uid}/runs/${validated.id}`).set(validated);
  },

  async fail(uid: string, runId: string, errorMessage: string): Promise<void> {
    await db.doc(`users/${uid}/runs/${runId}`).update({
      completedAt: new Date().toISOString(),
      error: errorMessage,
      state: 'error'
    });
  },

  async updateProgress(uid: string, runId: string, progress: number, step: string): Promise<void> {
    await db.doc(`users/${uid}/runs/${runId}`).update({
      progress: Math.max(0, Math.min(100, Math.round(progress))),
      step
    });
  }
};
