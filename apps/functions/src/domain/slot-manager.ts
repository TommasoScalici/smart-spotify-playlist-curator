import {
  MandatoryTrack,
  normalizeSpotifyUri,
  ReorderMode,
  SizeLimitStrategy
} from '@smart-spotify-curator/shared';

import { AiCandidateTrack, DomainTrack } from './types.js';

export interface ArrangePlaylistParams {
  aiTracks: readonly AiCandidateTrack[];
  mandatoryTracks: readonly MandatoryTrack[];
  reorderMode: ReorderMode;
  rng?: () => number;
  sizeLimitStrategy: SizeLimitStrategy;
  survivingTracks: readonly DomainTrack[];
  targetTotalTracks: number;
}

export interface PoolTrack {
  addedAt: Date;
  isAi: boolean;
  normalizedUri: string;
  originalIndex: number;
  popularity: number;
  primaryArtistKey: string;
  uri: string;
}

const TOP_AI_PRIORITY_SLOTS = 30;

/**
 * Arranges VIP mandatory tracks, surviving tracks, and new AI tracks into the target playlist grid.
 */
export function arrangePlaylist(params: ArrangePlaylistParams): string[] {
  const {
    aiTracks,
    mandatoryTracks,
    reorderMode,
    rng = Math.random,
    sizeLimitStrategy,
    survivingTracks,
    targetTotalTracks
  } = params;

  const uniqueMandatory = deduplicateMandatory(mandatoryTracks);
  const mandatorySet = new Set(uniqueMandatory.map((m) => normalizeSpotifyUri(m.uri)));

  const pool = buildCandidatePool(survivingTracks, aiTracks, mandatorySet);
  const effectiveTotalSlots = Math.min(targetTotalTracks, uniqueMandatory.length + pool.length);
  if (effectiveTotalSlots === 0) return [];

  const grid: Array<null | string> = new Array(effectiveTotalSlots).fill(null);

  // 1. Place VIPs and lock their indices
  const vipIndices = placeMandatoryTracks(
    grid,
    uniqueMandatory,
    reorderMode === 'full_shuffle',
    rng
  );

  // 2. Truncate candidate pool to fit open slots (always prioritizing new AI picks)
  const openSlots = grid.filter((slot) => slot === null).length;
  const selectedPool = truncatePool(pool, openSlots, sizeLimitStrategy, rng);

  // 3. Fill open slots according to reorder mode
  if (reorderMode === 'smart_diff') {
    return fillSmartDiff(grid, selectedPool);
  }

  return fillFullShuffle(grid, selectedPool, vipIndices, rng);
}

function buildCandidatePool(
  survivingTracks: readonly DomainTrack[],
  aiTracks: readonly AiCandidateTrack[],
  mandatorySet: ReadonlySet<string>
): PoolTrack[] {
  const seen = new Set<string>(mandatorySet);
  const pool: PoolTrack[] = [];
  let index = 0;

  for (const track of survivingTracks) {
    if (seen.has(track.normalizedUri)) continue;
    seen.add(track.normalizedUri);
    pool.push({
      addedAt: track.effectiveAddedAt,
      isAi: false,
      normalizedUri: track.normalizedUri,
      originalIndex: index++,
      popularity: track.popularity,
      primaryArtistKey: track.primaryArtistKey,
      uri: track.uri
    });
  }

  for (const track of aiTracks) {
    if (seen.has(track.normalizedUri)) continue;
    seen.add(track.normalizedUri);
    pool.push({
      addedAt: track.addedAt,
      isAi: true,
      normalizedUri: track.normalizedUri,
      originalIndex: index++,
      popularity: track.popularity,
      primaryArtistKey: track.primaryArtistKey,
      uri: track.uri
    });
  }

  return pool;
}

function deduplicateMandatory(mandatoryTracks: readonly MandatoryTrack[]): MandatoryTrack[] {
  const seen = new Set<string>();
  const result: MandatoryTrack[] = [];

  for (const track of mandatoryTracks) {
    const norm = normalizeSpotifyUri(track.uri);
    if (!seen.has(norm)) {
      seen.add(norm);
      result.push(track);
    }
  }
  return result;
}

function fillFullShuffle(
  grid: Array<null | string>,
  pool: readonly PoolTrack[],
  vipIndices: ReadonlySet<number>,
  rng: () => number
): string[] {
  const artistMap = new Map<string, string>();
  for (const track of pool) {
    artistMap.set(track.normalizedUri, track.primaryArtistKey);
  }

  const aiPool = pool.filter((t) => t.isAi);
  const nonAiPool = pool.filter((t) => !t.isAi);
  fisherYatesShuffle(aiPool, rng);

  // Prioritize AI tracks into top 30 open slots
  for (let i = 0; i < Math.min(TOP_AI_PRIORITY_SLOTS, grid.length) && aiPool.length > 0; i++) {
    if (grid[i] === null) {
      grid[i] = aiPool.shift()!.uri;
    }
  }

  const remaining = [...aiPool, ...nonAiPool];
  const buckets = new Map<string, PoolTrack[]>();
  for (const track of remaining) {
    const bucket = buckets.get(track.primaryArtistKey);
    if (bucket) {
      bucket.push(track);
    } else {
      buckets.set(track.primaryArtistKey, [track]);
    }
  }
  for (const bucket of buckets.values()) {
    fisherYatesShuffle(bucket, rng);
  }

  for (let i = 0; i < grid.length; i++) {
    if (grid[i] !== null) continue;

    const activeArtists = Array.from(buckets.entries())
      .filter(([, list]) => list.length > 0)
      .map(([artist]) => artist);

    if (activeArtists.length === 0) break;

    const prevUri = i > 0 ? grid[i - 1] : null;
    const prevArtist = prevUri ? artistMap.get(normalizeSpotifyUri(prevUri)) : undefined;

    let candidates = activeArtists;
    if (prevArtist && activeArtists.length > 1) {
      const nonAdjacent = activeArtists.filter((a) => a !== prevArtist);
      if (nonAdjacent.length > 0) candidates = nonAdjacent;
    }

    const chosenArtist = candidates[Math.floor(rng() * candidates.length)]!;
    const picked = buckets.get(chosenArtist)!.pop()!;
    grid[i] = picked.uri;
  }

  const result = grid.filter((uri): uri is string => uri !== null);

  // O(N) anti-adjacency pass using Map lookups, strictly respecting vipIndices
  const getArtistAt = (idx: number): string | undefined => {
    if (idx < 0 || idx >= result.length) return undefined;
    return artistMap.get(normalizeSpotifyUri(result[idx]!));
  };

  for (let i = 1; i < result.length; i++) {
    if (vipIndices.has(i) || vipIndices.has(i - 1)) continue;

    const prevArtist = getArtistAt(i - 1);
    const currArtist = getArtistAt(i);
    if (!prevArtist || !currArtist || prevArtist !== currArtist) continue;

    const afterCurrArtist = getArtistAt(i + 1);

    for (let j = 0; j < result.length; j++) {
      if (j === i || j === i - 1 || vipIndices.has(j)) continue;

      const swapArtist = getArtistAt(j);
      if (!swapArtist || swapArtist === currArtist) continue;

      const beforeSwapArtist = getArtistAt(j - 1);
      const afterSwapArtist = getArtistAt(j + 1);

      if (
        beforeSwapArtist !== currArtist &&
        afterSwapArtist !== currArtist &&
        swapArtist !== prevArtist &&
        swapArtist !== afterCurrArtist
      ) {
        const tmp = result[i]!;
        result[i] = result[j]!;
        result[j] = tmp;
        break;
      }
    }
  }

  return result;
}

function fillSmartDiff(grid: Array<null | string>, pool: readonly PoolTrack[]): string[] {
  // Surface new AI tracks at the top, keep surviving tracks in original relative order
  const aiTracks = pool.filter((t) => t.isAi);
  const survivors = pool.filter((t) => !t.isAi).sort((a, b) => a.originalIndex - b.originalIndex);

  const ordered = [...aiTracks, ...survivors];
  let cursor = 0;

  for (let i = 0; i < grid.length && cursor < ordered.length; i++) {
    if (grid[i] === null) {
      grid[i] = ordered[cursor]!.uri;
      cursor += 1;
    }
  }

  return grid.filter((uri): uri is string => uri !== null);
}

function findNearestEmptyIndex(grid: Array<null | string>, start: number, end: number): number {
  const totalSlots = grid.length;
  for (let offset = 1; start - offset >= 0 || end + offset < totalSlots; offset++) {
    const left = start - offset;
    if (left >= 0 && grid[left] === null) return left;
    const right = end + offset;
    if (right < totalSlots && grid[right] === null) return right;
  }
  return -1;
}

function fisherYatesShuffle<T>(items: T[], rng: () => number): void {
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = items[i]!;
    items[i] = items[j]!;
    items[j] = tmp;
  }
}

function placeMandatoryTracks(
  grid: Array<null | string>,
  mandatoryTracks: readonly MandatoryTrack[],
  randomizeRange: boolean,
  rng: () => number
): Set<number> {
  const totalSlots = grid.length;
  const vipIndices = new Set<number>();

  // Phase A: Exact pinned positions (min === max)
  for (const meta of mandatoryTracks) {
    const { max, min } = meta.positionRange;
    if (min === max) {
      const idx = min - 1;
      if (idx >= 0 && idx < totalSlots && grid[idx] === null) {
        grid[idx] = meta.uri;
        vipIndices.add(idx);
      }
    }
  }

  // Phase B: Ranged positions (min < max)
  for (const meta of mandatoryTracks) {
    const { max, min } = meta.positionRange;
    if (min !== max) {
      const start = Math.max(0, Math.min(totalSlots - 1, min - 1));
      const end = Math.max(start, Math.min(totalSlots - 1, max - 1));

      const available: number[] = [];
      for (let i = start; i <= end; i++) {
        if (grid[i] === null) available.push(i);
      }

      if (available.length > 0) {
        const chosen = randomizeRange
          ? available[Math.floor(rng() * available.length)]!
          : available[0]!;
        grid[chosen] = meta.uri;
        vipIndices.add(chosen);
      } else {
        const nearest = findNearestEmptyIndex(grid, start, end);
        if (nearest !== -1) {
          grid[nearest] = meta.uri;
          vipIndices.add(nearest);
        }
      }
    }
  }

  // Phase C: Fallback for any unplaced VIP
  const placedSet = new Set(
    grid.filter((u): u is string => u !== null).map((u) => normalizeSpotifyUri(u))
  );
  for (const meta of mandatoryTracks) {
    const norm = normalizeSpotifyUri(meta.uri);
    if (!placedSet.has(norm)) {
      const emptyIdx = grid.indexOf(null);
      if (emptyIdx !== -1) {
        grid[emptyIdx] = meta.uri;
        vipIndices.add(emptyIdx);
        placedSet.add(norm);
      }
    }
  }

  return vipIndices;
}

function truncatePool(
  pool: readonly PoolTrack[],
  limit: number,
  strategy: SizeLimitStrategy,
  rng: () => number
): PoolTrack[] {
  if (pool.length <= limit) return [...pool];

  const aiPool = pool.filter((t) => t.isAi);
  const survivorPool = pool.filter((t) => !t.isAi);

  if (aiPool.length >= limit) {
    return aiPool.slice(0, limit);
  }

  const remainingSlots = limit - aiPool.length;
  const sortedSurvivors = [...survivorPool];

  switch (strategy) {
    case 'drop_least_popular':
      sortedSurvivors.sort((a, b) => b.popularity - a.popularity);
      break;
    case 'drop_most_popular':
      sortedSurvivors.sort((a, b) => a.popularity - b.popularity);
      break;
    case 'drop_newest':
      sortedSurvivors.sort((a, b) => a.addedAt.getTime() - b.addedAt.getTime());
      break;
    case 'drop_oldest':
      sortedSurvivors.sort((a, b) => b.addedAt.getTime() - a.addedAt.getTime());
      break;
    case 'drop_random':
    default:
      fisherYatesShuffle(sortedSurvivors, rng);
      break;
  }

  const keptSurvivors = sortedSurvivors.slice(0, remainingSlots);
  return [...keptSurvivors, ...aiPool];
}
