import {
  BlacklistEntry,
  BlacklistEntrySchema,
  getPlaylistDocId,
  getTrackDocId
} from '@smart-spotify-curator/shared';

import { db } from '../infra/firebase.js';

export const BlacklistRepository = {
  async addEntries(
    uid: string,
    playlistUri: string,
    entries: readonly BlacklistEntry[]
  ): Promise<void> {
    if (entries.length === 0) return;

    const playlistDocId = getPlaylistDocId(playlistUri);
    const colRef = db.collection(`users/${uid}/playlists/${playlistDocId}/blacklist`);

    for (let i = 0; i < entries.length; i += 400) {
      const batch = db.batch();
      for (const entry of entries.slice(i, i + 400)) {
        const validated = BlacklistEntrySchema.parse(entry);
        const docRef = colRef.doc(getTrackDocId(validated.uri));
        batch.set(docRef, validated);
      }
      await batch.commit();
    }
  },

  async getActiveEntries(
    uid: string,
    playlistUri: string,
    now: Date = new Date()
  ): Promise<BlacklistEntry[]> {
    const playlistDocId = getPlaylistDocId(playlistUri);
    const snap = await db.collection(`users/${uid}/playlists/${playlistDocId}/blacklist`).get();
    const active: BlacklistEntry[] = [];

    for (const docSnap of snap.docs) {
      const parsed = BlacklistEntrySchema.safeParse(docSnap.data());
      if (!parsed.success) continue;

      const entry = parsed.data;
      if (entry.expiresAt === null || new Date(entry.expiresAt).getTime() > now.getTime()) {
        active.push(entry);
      }
    }

    return active;
  }
};
