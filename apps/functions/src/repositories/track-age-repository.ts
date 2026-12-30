import { getPlaylistDocId } from '@smart-spotify-curator/shared';
import { z } from 'zod';

import { db } from '../infra/firebase.js';

const TrackAgesDocSchema = z.object({
  ages: z.record(z.string(), z.iso.datetime()),
  updatedAt: z.iso.datetime()
});

export const TrackAgeRepository = {
  async getTrackAges(uid: string, playlistUri: string): Promise<Record<string, string>> {
    const playlistDocId = getPlaylistDocId(playlistUri);
    const snap = await db.doc(`users/${uid}/playlists/${playlistDocId}/meta/trackAges`).get();
    if (!snap.exists) return {};

    const parsed = TrackAgesDocSchema.safeParse(snap.data());
    return parsed.success ? parsed.data.ages : {};
  },

  async syncTrackAges(
    uid: string,
    playlistUri: string,
    ages: Record<string, string>
  ): Promise<void> {
    const playlistDocId = getPlaylistDocId(playlistUri);
    await db.doc(`users/${uid}/playlists/${playlistDocId}/meta/trackAges`).set({
      ages,
      updatedAt: new Date().toISOString()
    });
  }
};
