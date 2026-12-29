import { SpotifyUserProfile, SpotifyUserProfileSchema } from '@smart-spotify-curator/shared';

import { db } from '../infra/firebase.js';

export const UserRepository = {
  async getProfile(uid: string): Promise<null | SpotifyUserProfile> {
    const snap = await db.doc(`users/${uid}`).get();
    if (!snap.exists) return null;
    const parsed = SpotifyUserProfileSchema.safeParse(snap.data());
    return parsed.success ? parsed.data : null;
  },

  async upsertProfile(uid: string, profile: SpotifyUserProfile): Promise<void> {
    const validated = SpotifyUserProfileSchema.parse(profile);
    await db.doc(`users/${uid}`).set(validated, { merge: true });
  }
};
