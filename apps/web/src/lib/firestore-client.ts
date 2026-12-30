import {
  type ActivityRun,
  ActivityRunSchema,
  type BlacklistEntry,
  BlacklistEntrySchema,
  getPlaylistDocId,
  getTrackDocId,
  normalizeSpotifyUri,
  type PlaylistConfig,
  PlaylistConfigSchema,
  type SpotifyUserProfile,
  SpotifyUserProfileSchema
} from '@smart-spotify-curator/shared';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  orderBy,
  query,
  setDoc,
  type Unsubscribe,
  updateDoc,
  where
} from 'firebase/firestore';

import { db } from '@/lib/firebase';

export async function addBlacklistEntry(
  uid: string,
  playlistUri: string,
  entry: { artist: string; imageUrl?: string; name: string; uri: string }
): Promise<void> {
  const normalizedUri = normalizeSpotifyUri(entry.uri);
  const playlistDocId = getPlaylistDocId(playlistUri);
  const trackDocId = getTrackDocId(normalizedUri);
  const nowIso = new Date().toISOString();

  const payload = stripUndefined({
    artist: entry.artist,
    createdAt: nowIso,
    expiresAt: null,
    imageUrl: entry.imageUrl,
    name: entry.name,
    reason: 'user_rejected' as const,
    uri: normalizedUri
  });

  await setDoc(doc(db, 'users', uid, 'playlists', playlistDocId, 'blacklist', trackDocId), payload);
}

export async function createPlaylistConfig(uid: string, input: PlaylistConfig): Promise<void> {
  const parsed = PlaylistConfigSchema.parse(input);
  const nowIso = new Date().toISOString();
  const docId = getPlaylistDocId(parsed.id);

  // Omit server-managed fields (lastCuratedAt, curationLockTimestamp) on create per firestore.rules
  const payload = stripUndefined({
    aiGeneration: parsed.aiGeneration,
    createdAt: nowIso,
    curationRules: parsed.curationRules,
    id: parsed.id,
    imageUrl: parsed.imageUrl ?? null,
    mandatoryTracks: parsed.mandatoryTracks,
    name: parsed.name,
    settings: parsed.settings,
    updatedAt: nowIso
  });

  await setDoc(doc(db, 'users', uid, 'playlists', docId), payload);
}

export async function deletePlaylistConfig(uid: string, playlistUri: string): Promise<void> {
  const docId = getPlaylistDocId(playlistUri);
  await deleteDoc(doc(db, 'users', uid, 'playlists', docId));
}

export async function deleteRun(uid: string, runId: string): Promise<void> {
  await deleteDoc(doc(db, 'users', uid, 'runs', runId));
}

export async function getUserProfile(uid: string): Promise<null | SpotifyUserProfile> {
  const snapshot = await getDoc(doc(db, 'users', uid));
  if (!snapshot.exists()) return null;
  const parsed = SpotifyUserProfileSchema.safeParse(snapshot.data());
  return parsed.success ? parsed.data : null;
}

export async function removeBlacklistEntry(
  uid: string,
  playlistUri: string,
  trackUri: string
): Promise<void> {
  const playlistDocId = getPlaylistDocId(playlistUri);
  const trackDocId = getTrackDocId(trackUri);
  await deleteDoc(doc(db, 'users', uid, 'playlists', playlistDocId, 'blacklist', trackDocId));
}

export function subscribeBlacklist(
  uid: string,
  playlistUri: string,
  onData: (entries: BlacklistEntry[]) => void,
  onError?: (error: Error) => void
): Unsubscribe {
  const playlistDocId = getPlaylistDocId(playlistUri);
  const colRef = collection(db, 'users', uid, 'playlists', playlistDocId, 'blacklist');
  return onSnapshot(
    colRef,
    (snapshot) => {
      const entries: BlacklistEntry[] = [];
      for (const docSnap of snapshot.docs) {
        const parsed = BlacklistEntrySchema.safeParse(docSnap.data());
        if (parsed.success) {
          entries.push(parsed.data);
        }
      }
      entries.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      onData(entries);
    },
    (err) => {
      onError?.(err);
    }
  );
}

export function subscribePlaylists(
  uid: string,
  onData: (playlists: PlaylistConfig[]) => void,
  onError?: (error: Error) => void
): Unsubscribe {
  const colRef = collection(db, 'users', uid, 'playlists');
  return onSnapshot(
    colRef,
    (snapshot) => {
      const items: PlaylistConfig[] = [];
      for (const docSnap of snapshot.docs) {
        const parsed = PlaylistConfigSchema.safeParse(docSnap.data());
        if (parsed.success) {
          items.push(parsed.data);
        }
      }
      items.sort((a, b) => a.name.localeCompare(b.name));
      onData(items);
    },
    (err) => {
      onError?.(err);
    }
  );
}

export function subscribeRuns(
  uid: string,
  playlistUri: null | string,
  onData: (runs: ActivityRun[]) => void,
  onError?: (error: Error) => void
): Unsubscribe {
  const colRef = collection(db, 'users', uid, 'runs');
  const q = playlistUri
    ? query(
        colRef,
        where('playlistId', '==', normalizeSpotifyUri(playlistUri)),
        orderBy('createdAt', 'desc'),
        limit(25)
      )
    : query(colRef, orderBy('createdAt', 'desc'), limit(25));

  return onSnapshot(
    q,
    (snapshot) => {
      const runs: ActivityRun[] = [];
      for (const docSnap of snapshot.docs) {
        const parsed = ActivityRunSchema.safeParse({ id: docSnap.id, ...docSnap.data() });
        if (parsed.success) {
          runs.push(parsed.data);
        }
      }
      onData(runs);
    },
    (err) => {
      onError?.(err);
    }
  );
}

export async function updatePlaylistConfig(uid: string, input: PlaylistConfig): Promise<void> {
  const parsed = PlaylistConfigSchema.parse(input);
  const nowIso = new Date().toISOString();
  const docId = getPlaylistDocId(parsed.id);

  // Preserve immutable/server-managed fields (id, createdAt, lastCuratedAt, curationLockTimestamp)
  const payload = stripUndefined({
    aiGeneration: parsed.aiGeneration,
    curationRules: parsed.curationRules,
    imageUrl: parsed.imageUrl ?? null,
    mandatoryTracks: parsed.mandatoryTracks,
    name: parsed.name,
    settings: parsed.settings,
    updatedAt: nowIso
  });

  await updateDoc(doc(db, 'users', uid, 'playlists', docId), payload);
}

function stripUndefined<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefined(item)) as T;
  }

  if (value !== null && typeof value === 'object') {
    const cleaned: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(value)) {
      if (val !== undefined) {
        cleaned[key] = stripUndefined(val);
      }
    }
    return cleaned as T;
  }

  return value;
}
