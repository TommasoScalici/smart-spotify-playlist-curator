import {
  getPlaylistDocId,
  PlaylistConfig,
  PlaylistConfigSchema
} from '@smart-spotify-curator/shared';
import * as logger from 'firebase-functions/logger';
import { HttpsError } from 'firebase-functions/v2/https';

import { db, FieldValue } from '../infra/firebase.js';

const DEFAULT_LOCK_STALE_MS = 600_000;

export const PlaylistRepository = {
  async acquireLock(
    uid: string,
    playlistUri: string,
    staleMs: number = DEFAULT_LOCK_STALE_MS
  ): Promise<void> {
    const docRef = db.doc(`users/${uid}/playlists/${getPlaylistDocId(playlistUri)}`);

    await db.runTransaction(async (tx) => {
      const snap = await tx.get(docRef);
      if (!snap.exists) {
        throw new HttpsError('not-found', 'Playlist configuration not found.');
      }

      const data = snap.data();
      const rawLock = data?.curationLockTimestamp;

      if (rawLock) {
        let lockTimeMs = 0;
        if (typeof rawLock === 'string') {
          lockTimeMs = new Date(rawLock).getTime();
        } else if (typeof rawLock?.toMillis === 'function') {
          lockTimeMs = rawLock.toMillis();
        }

        if (Date.now() - lockTimeMs < staleMs) {
          throw new HttpsError(
            'aborted',
            'This playlist is currently being curated. Please wait a moment.'
          );
        }

        logger.warn(`Stale lock detected for ${playlistUri}; overriding.`);
      }

      tx.update(docRef, { curationLockTimestamp: FieldValue.serverTimestamp() });
    });
  },

  async getById(uid: string, playlistUri: string): Promise<null | PlaylistConfig> {
    const docRef = db.doc(`users/${uid}/playlists/${getPlaylistDocId(playlistUri)}`);
    const snap = await docRef.get();
    if (!snap.exists) return null;

    const parsed = PlaylistConfigSchema.safeParse(snap.data());
    if (!parsed.success) {
      const issues = parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join(', ');
      throw new HttpsError('failed-precondition', `Invalid playlist configuration: ${issues}`);
    }

    return parsed.data;
  },

  async list(uid: string): Promise<PlaylistConfig[]> {
    const snap = await db.collection(`users/${uid}/playlists`).get();
    const configs: PlaylistConfig[] = [];

    for (const docSnap of snap.docs) {
      const parsed = PlaylistConfigSchema.safeParse(docSnap.data());
      if (parsed.success) {
        configs.push(parsed.data);
      } else {
        logger.warn(`Skipping invalid playlist doc ${docSnap.id}`, {
          issues: parsed.error.issues
        });
      }
    }

    return configs;
  },

  async releaseLock(uid: string, playlistUri: string): Promise<void> {
    const docRef = db.doc(`users/${uid}/playlists/${getPlaylistDocId(playlistUri)}`);
    await docRef.update({ curationLockTimestamp: null });
  },

  async updateLastCuratedAt(uid: string, playlistUri: string, isoTimestamp: string): Promise<void> {
    const docRef = db.doc(`users/${uid}/playlists/${getPlaylistDocId(playlistUri)}`);
    await docRef.update({ lastCuratedAt: isoTimestamp });
  }
};
