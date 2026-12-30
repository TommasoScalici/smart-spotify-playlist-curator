import {
  normalizeSpotifyUri,
  PlaylistConfig,
  PlaylistHealth,
  TrackItem
} from '@smart-spotify-curator/shared';

import { PlaylistMetadata } from '../spotify/spotify-client.js';
import { cleanTracks, resolveEffectiveAddedAt } from './track-cleaner.js';
import { extractPrimaryArtistKey } from './types.js';

const MS_PER_DAY = 86_400_000;
const EXPIRING_SOON_WINDOW_DAYS = 7;

export interface CalculateHealthParams {
  config: PlaylistConfig;
  metadata: PlaylistMetadata;
  now?: Date;
  trackAges?: Readonly<Record<string, string>>;
  tracks: readonly TrackItem[];
}

/**
 * Computes real-time playlist health metrics from live Spotify tracks and config rules.
 */
export function calculatePlaylistHealth(params: CalculateHealthParams): PlaylistHealth {
  const { config, metadata, now = new Date(), trackAges, tracks } = params;

  const cleaned = cleanTracks({
    config,
    currentTracks: tracks,
    now,
    trackAges
  });

  const duplicateCount = cleaned.removed.filter((t) => t.reason === 'duplicate').length;
  const expiredCount = cleaned.removed.filter((t) => t.reason === 'expired').length;

  const maxAgeDays = config.curationRules.maxTrackAgeDays;
  const presentSet = new Set(tracks.map((t) => normalizeSpotifyUri(t.uri)));

  let totalAgeDays = 0;
  let ageSampleCount = 0;

  const artistCounts = new Map<string, { count: number; displayName: string }>();

  for (const track of tracks) {
    if (track.isLocal || track.isEpisode) continue;

    const addedDate = resolveEffectiveAddedAt(track, config.curationRules.reorderMode, trackAges);
    const ageDays = Math.max(0, (now.getTime() - addedDate.getTime()) / MS_PER_DAY);

    totalAgeDays += ageDays;
    ageSampleCount += 1;

    const artistKey = extractPrimaryArtistKey(track.artist);
    const existing = artistCounts.get(artistKey);
    if (existing) {
      existing.count += 1;
    } else {
      artistCounts.set(artistKey, { count: 1, displayName: track.artist });
    }
  }

  let expiringSoonCount = 0;
  for (const track of cleaned.surviving) {
    if (track.isVip) continue;
    const ageDays = Math.max(0, (now.getTime() - track.effectiveAddedAt.getTime()) / MS_PER_DAY);
    if (ageDays <= maxAgeDays && ageDays > Math.max(0, maxAgeDays - EXPIRING_SOON_WINDOW_DAYS)) {
      expiringSoonCount += 1;
    }
  }

  const topArtists = Array.from(artistCounts.values())
    .sort((a, b) => b.count - a.count)
    .slice(0, 8)
    .map((entry) => ({ artist: entry.displayName, count: entry.count }));

  const averageTrackAgeDays =
    ageSampleCount > 0 ? Math.round((totalAgeDays / ageSampleCount) * 10) / 10 : 0;

  const vipPresentCount = config.mandatoryTracks.filter((m) =>
    presentSet.has(normalizeSpotifyUri(m.uri))
  ).length;

  const activityTimestamps = tracks
    .map((t) => new Date(t.addedAt).getTime())
    .filter((ms) => !Number.isNaN(ms));
  if (config.lastCuratedAt) {
    const curatedMs = new Date(config.lastCuratedAt).getTime();
    if (!Number.isNaN(curatedMs)) activityTimestamps.push(curatedMs);
  }

  const lastUpdated =
    activityTimestamps.length > 0
      ? new Date(Math.max(...activityTimestamps)).toISOString()
      : now.toISOString();

  return {
    averageTrackAgeDays,
    description: metadata.description ?? config.settings.spotifyDescription,
    duplicateCount,
    expiredCount,
    expiringSoonCount,
    followers: metadata.followers,
    imageUrl: metadata.imageUrl ?? config.imageUrl ?? null,
    lastUpdated,
    name: metadata.name || config.name,
    playlistId: config.id,
    targetTracks: config.settings.targetTotalTracks,
    topArtists,
    totalTracks: tracks.length,
    uniqueArtistsCount: artistCounts.size,
    vipPresentCount,
    vipTotalCount: config.mandatoryTracks.length
  };
}
