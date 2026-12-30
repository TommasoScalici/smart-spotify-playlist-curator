import {
  normalizeSpotifyUri,
  PlaylistConfig,
  RemovalReason,
  RemovedTrackDiff,
  TrackItem
} from '@smart-spotify-curator/shared';

import {
  buildTrackSignature,
  CleanedTracksResult,
  DomainTrack,
  extractPrimaryArtistKey
} from './types.js';

const MS_PER_DAY = 86_400_000;

export interface CleanTracksParams {
  config: PlaylistConfig;
  currentTracks: readonly TrackItem[];
  now?: Date;
  trackAges?: Readonly<Record<string, string>>;
}

/**
 * Applies deterministic cleanup rules (unsupported formats, deduplication,
 * max track age, and per-artist cap) while protecting VIP mandatory tracks.
 */
export function cleanTracks(params: CleanTracksParams): CleanedTracksResult {
  const { config, currentTracks, now = new Date(), trackAges } = params;
  const { curationRules, mandatoryTracks } = config;
  const maxAgeMs = curationRules.maxTrackAgeDays * MS_PER_DAY;
  const vipSet = new Set(mandatoryTracks.map((m) => normalizeSpotifyUri(m.uri)));

  const surviving: DomainTrack[] = [];
  const removed: RemovedTrackDiff[] = [];
  const removalReasonMap = new Map<string, RemovalReason>();

  const seenUris = new Set<string>();
  const seenSignatures = new Set<string>();
  const artistCounts = new Map<string, number>();

  let hasEpisodes = false;
  let hasLocalTracks = false;

  const recordRemoval = (item: TrackItem, normalizedUri: string, reason: RemovalReason) => {
    removed.push({
      artist: item.artist,
      imageUrl: item.imageUrl,
      name: item.name,
      reason,
      uri: item.uri
    });
    if (!removalReasonMap.has(normalizedUri)) {
      removalReasonMap.set(normalizedUri, reason);
    }
  };

  for (const item of currentTracks) {
    const normalizedUri = normalizeSpotifyUri(item.uri);

    if (item.isLocal || item.isEpisode) {
      if (item.isLocal) hasLocalTracks = true;
      if (item.isEpisode) hasEpisodes = true;
      recordRemoval(item, normalizedUri, 'unsupported_format');
      continue;
    }

    const signature = buildTrackSignature(item.name, item.artist);
    if (
      curationRules.removeDuplicates &&
      (seenUris.has(normalizedUri) || seenSignatures.has(signature))
    ) {
      recordRemoval(item, normalizedUri, 'duplicate');
      continue;
    }
    seenUris.add(normalizedUri);
    seenSignatures.add(signature);

    const isVip = vipSet.has(normalizedUri);
    const effectiveAddedAt = resolveEffectiveAddedAt(item, curationRules.reorderMode, trackAges);

    if (!isVip && now.getTime() - effectiveAddedAt.getTime() > maxAgeMs) {
      recordRemoval(item, normalizedUri, 'expired');
      continue;
    }

    const primaryArtistKey = extractPrimaryArtistKey(item.artist);
    const isVarious = primaryArtistKey === 'various artists';
    const currentArtistCount = artistCounts.get(primaryArtistKey) ?? 0;

    if (!isVarious && !isVip && currentArtistCount >= curationRules.maxTracksPerArtist) {
      recordRemoval(item, normalizedUri, 'artist_limit');
      continue;
    }

    if (!isVarious) {
      artistCounts.set(primaryArtistKey, currentArtistCount + 1);
    }

    surviving.push({
      album: item.album,
      artist: item.artist,
      effectiveAddedAt,
      imageUrl: item.imageUrl,
      isVip,
      name: item.name,
      normalizedUri,
      popularity: item.popularity,
      primaryArtistKey,
      uri: item.uri
    });
  }

  return {
    hasEpisodes,
    hasLocalTracks,
    removalReasonMap,
    removed,
    surviving
  };
}

/**
 * Resolves the effective addition timestamp for a track, honoring Firestore's
 * tracked `firstSeenAt` date when `reorderMode === 'full_shuffle'`.
 */
export function resolveEffectiveAddedAt(
  item: TrackItem,
  reorderMode: PlaylistConfig['curationRules']['reorderMode'],
  trackAges?: Readonly<Record<string, string>>
): Date {
  const normalizedUri = normalizeSpotifyUri(item.uri);
  if (reorderMode === 'full_shuffle' && trackAges) {
    const trackedIso = trackAges[normalizedUri];
    if (trackedIso) {
      const parsed = new Date(trackedIso);
      if (!Number.isNaN(parsed.getTime())) {
        return parsed;
      }
    }
  }
  const fallback = new Date(item.addedAt);
  return Number.isNaN(fallback.getTime()) ? new Date() : fallback;
}
