import {
  MandatoryTrack,
  normalizeSpotifyUri,
  ReorderMode,
  SizeLimitStrategy
} from '@smart-spotify-curator/shared';

import { AiCandidateTrack, DomainTrack } from './types.js';

export interface ArrangePlaylistParams {
  aiTracks: readonly AiCandidateTrack[];
  currentUris?: readonly string[];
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
    currentUris = [],
    mandatoryTracks,
    reorderMode,
    rng = Math.random,
    sizeLimitStrategy,
    survivingTracks,
    targetTotalTracks
  } = params;

  const uniqueMandatory = deduplicateMandatory(mandatoryTracks);
  const mandatorySet = new Set(uniqueMandatory.map((m) => normalizeSpotifyUri(m.uri)));

  const artistMap = buildArtistMap(survivingTracks, aiTracks, uniqueMandatory);
  const currentIndexMap = buildCurrentIndexMap(currentUris);

  const pool = buildCandidatePool(survivingTracks, aiTracks, mandatorySet);
  const effectiveTotalSlots = Math.min(targetTotalTracks, uniqueMandatory.length + pool.length);
  if (effectiveTotalSlots === 0) return [];

  const grid: Array<null | string> = new Array(effectiveTotalSlots).fill(null);

  // 1. Place VIPs and lock their indices (dispersing same-artist VIPs across ranges)
  const vipIndices = placeMandatoryTracks(
    grid,
    uniqueMandatory,
    artistMap,
    currentIndexMap,
    reorderMode === 'full_shuffle',
    rng
  );

  // 2. Truncate candidate pool to fit open slots (always prioritizing new AI picks)
  const openSlots = grid.filter((slot) => slot === null).length;
  const selectedPool = truncatePool(pool, openSlots, sizeLimitStrategy, rng);

  // 3. Fill open slots according to reorder mode with global anti-adjacency
  if (reorderMode === 'smart_diff') {
    return fillSmartDiff(grid, selectedPool, vipIndices, artistMap);
  }

  return fillFullShuffle(grid, selectedPool, vipIndices, artistMap, rng);
}

function buildArtistMap(
  survivingTracks: readonly DomainTrack[],
  aiTracks: readonly AiCandidateTrack[],
  mandatoryTracks: readonly MandatoryTrack[]
): Map<string, string> {
  const map = new Map<string, string>();
  for (const track of survivingTracks) {
    map.set(track.normalizedUri, track.primaryArtistKey);
  }
  for (const track of aiTracks) {
    map.set(track.normalizedUri, track.primaryArtistKey);
  }
  for (const meta of mandatoryTracks) {
    const norm = normalizeSpotifyUri(meta.uri);
    if (!map.has(norm) && meta.artist) {
      const primary = meta.artist.split(',')[0]?.trim().toLowerCase();
      if (primary) {
        map.set(norm, primary);
      }
    }
  }
  return map;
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

function buildCurrentIndexMap(currentUris: readonly string[]): Map<string, number> {
  const map = new Map<string, number>();
  currentUris.forEach((uri, idx) => {
    const norm = normalizeSpotifyUri(uri);
    if (!map.has(norm)) {
      map.set(norm, idx);
    }
  });
  return map;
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
  artistMap: ReadonlyMap<string, string>,
  rng: () => number
): string[] {
  const aiPool = pool.filter((t) => t.isAi);
  const nonAiPool = pool.filter((t) => !t.isAi);
  fisherYatesShuffle(aiPool, rng);

  // Prioritize AI tracks into top 30 open slots without colliding with locked neighbors
  for (let i = 0; i < Math.min(TOP_AI_PRIORITY_SLOTS, grid.length) && aiPool.length > 0; i++) {
    if (grid[i] !== null) continue;
    const pickedIdx = findNonCollidingIndex(aiPool, grid, i, artistMap);
    grid[i] = aiPool.splice(pickedIdx, 1)[0]!.uri;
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

    const prevArtist = getGridArtistAt(grid, i - 1, artistMap);
    const nextArtist = getGridArtistAt(grid, i + 1, artistMap);

    let candidates = activeArtists.filter((a) => a !== prevArtist && a !== nextArtist);
    if (candidates.length === 0 && prevArtist) {
      candidates = activeArtists.filter((a) => a !== prevArtist);
    }
    if (candidates.length === 0) {
      candidates = activeArtists;
    }

    const chosenArtist = candidates[Math.floor(rng() * candidates.length)]!;
    const picked = buckets.get(chosenArtist)!.pop()!;
    grid[i] = picked.uri;
  }

  const result = grid.filter((uri): uri is string => uri !== null);
  return resolveAdjacencyConflicts(result, vipIndices, artistMap);
}

function fillSmartDiff(
  grid: Array<null | string>,
  pool: readonly PoolTrack[],
  vipIndices: ReadonlySet<number>,
  artistMap: ReadonlyMap<string, string>
): string[] {
  // Surface new AI tracks at the top, keep surviving tracks in original relative order,
  // while picking the earliest non-colliding candidate for each open slot.
  const aiTracks = pool.filter((t) => t.isAi);
  const survivors = pool.filter((t) => !t.isAi).sort((a, b) => a.originalIndex - b.originalIndex);
  const queue = [...aiTracks, ...survivors];

  for (let i = 0; i < grid.length && queue.length > 0; i++) {
    if (grid[i] !== null) continue;
    const pickedIdx = findNonCollidingIndex(queue, grid, i, artistMap);
    grid[i] = queue.splice(pickedIdx, 1)[0]!.uri;
  }

  const result = grid.filter((uri): uri is string => uri !== null);
  return resolveAdjacencyConflicts(result, vipIndices, artistMap);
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

function findNonCollidingIndex(
  queue: readonly PoolTrack[],
  grid: readonly (null | string)[],
  slotIndex: number,
  artistMap: ReadonlyMap<string, string>
): number {
  const prevArtist = getGridArtistAt(grid, slotIndex - 1, artistMap);
  const nextArtist = getGridArtistAt(grid, slotIndex + 1, artistMap);

  const matchIdx = queue.findIndex(
    (item) => item.primaryArtistKey !== prevArtist && item.primaryArtistKey !== nextArtist
  );
  return matchIdx !== -1 ? matchIdx : 0;
}

function fisherYatesShuffle<T>(items: T[], rng: () => number): void {
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = items[i]!;
    items[i] = items[j]!;
    items[j] = tmp;
  }
}

function getGridArtistAt(
  grid: readonly (null | string)[],
  idx: number,
  artistMap: ReadonlyMap<string, string>
): string | undefined {
  if (idx < 0 || idx >= grid.length) return undefined;
  const uri = grid[idx];
  return uri ? artistMap.get(normalizeSpotifyUri(uri)) : undefined;
}

function pickDispersedSlot(params: {
  artistKey: string | undefined;
  artistMap: ReadonlyMap<string, string>;
  available: readonly number[];
  grid: readonly (null | string)[];
  randomizeTieBreak: boolean;
  rng: () => number;
  vipIndices: ReadonlySet<number>;
}): number {
  const { artistKey, artistMap, available, grid, randomizeTieBreak, rng, vipIndices } = params;

  const sameArtistPlaced: number[] = [];
  if (artistKey) {
    for (let i = 0; i < grid.length; i++) {
      const uri = grid[i];
      if (!uri) continue;
      if (artistMap.get(normalizeSpotifyUri(uri)) === artistKey) {
        sameArtistPlaced.push(i);
      }
    }
  }

  const scored = available.map((idx) => {
    const sameArtistMinDist =
      sameArtistPlaced.length === 0
        ? Number.POSITIVE_INFINITY
        : Math.min(...sameArtistPlaced.map((p) => Math.abs(idx - p)));
    const anyVipMinDist =
      vipIndices.size === 0
        ? Number.POSITIVE_INFINITY
        : Math.min(...Array.from(vipIndices).map((p) => Math.abs(idx - p)));
    return { anyVipMinDist, idx, sameArtistMinDist };
  });

  const nonAdjacent = scored.filter((s) => s.sameArtistMinDist > 1);
  const candidates = nonAdjacent.length > 0 ? nonAdjacent : scored;

  const maxSameDist = Math.max(...candidates.map((s) => s.sameArtistMinDist));
  const bestSame = candidates.filter((s) => s.sameArtistMinDist === maxSameDist);

  const maxVipDist = Math.max(...bestSame.map((s) => s.anyVipMinDist));
  const bestOverall = bestSame.filter((s) => s.anyVipMinDist === maxVipDist);

  if (randomizeTieBreak) {
    return bestOverall[Math.floor(rng() * bestOverall.length)]!.idx;
  }
  return bestOverall[0]!.idx;
}

function placeMandatoryTracks(
  grid: Array<null | string>,
  mandatoryTracks: readonly MandatoryTrack[],
  artistMap: ReadonlyMap<string, string>,
  currentIndexMap: ReadonlyMap<string, number>,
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

  // Phase B: Ranged positions (min < max), tightest ranges first
  const ranged = mandatoryTracks
    .filter((m) => m.positionRange.min !== m.positionRange.max)
    .sort(
      (a, b) =>
        a.positionRange.max - a.positionRange.min - (b.positionRange.max - b.positionRange.min)
    );

  for (const meta of ranged) {
    const { max, min } = meta.positionRange;
    const start = Math.max(0, Math.min(totalSlots - 1, min - 1));
    const end = Math.max(start, Math.min(totalSlots - 1, max - 1));
    const artistKey = artistMap.get(normalizeSpotifyUri(meta.uri));

    const available: number[] = [];
    for (let i = start; i <= end; i++) {
      if (grid[i] === null) available.push(i);
    }

    if (available.length > 0) {
      let chosen: null | number = null;

      // In smart_diff, preserve an already well-placed VIP if non-adjacent to same artist
      if (!randomizeRange) {
        const existingIdx = currentIndexMap.get(normalizeSpotifyUri(meta.uri));
        if (
          existingIdx !== undefined &&
          existingIdx >= start &&
          existingIdx <= end &&
          grid[existingIdx] === null
        ) {
          const prevArtist = getGridArtistAt(grid, existingIdx - 1, artistMap);
          const nextArtist = getGridArtistAt(grid, existingIdx + 1, artistMap);
          if (!artistKey || (prevArtist !== artistKey && nextArtist !== artistKey)) {
            chosen = existingIdx;
          }
        }
      }

      if (chosen === null) {
        chosen = pickDispersedSlot({
          artistKey,
          artistMap,
          available,
          grid,
          randomizeTieBreak: randomizeRange,
          rng,
          vipIndices
        });
      }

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

function resolveAdjacencyConflicts(
  items: string[],
  vipIndices: ReadonlySet<number>,
  artistMap: ReadonlyMap<string, string>
): string[] {
  const result = [...items];
  const getArtistAt = (idx: number): string | undefined => {
    if (idx < 0 || idx >= result.length) return undefined;
    return artistMap.get(normalizeSpotifyUri(result[idx]!));
  };

  for (let i = 1; i < result.length; i++) {
    const prevArtist = getArtistAt(i - 1);
    const currArtist = getArtistAt(i);
    if (!prevArtist || !currArtist || prevArtist !== currArtist) continue;

    // Pick which of the colliding pair is movable (never move a VIP-locked index)
    let movableIdx: null | number = null;
    if (!vipIndices.has(i)) {
      movableIdx = i;
    } else if (!vipIndices.has(i - 1)) {
      movableIdx = i - 1;
    }
    if (movableIdx === null) continue;

    const movableArtist = getArtistAt(movableIdx)!;
    const beforeMovable = getArtistAt(movableIdx - 1);
    const afterMovable = getArtistAt(movableIdx + 1);

    for (let j = 0; j < result.length; j++) {
      if (j === movableIdx || vipIndices.has(j)) continue;
      const swapArtist = getArtistAt(j);
      if (!swapArtist || swapArtist === movableArtist) continue;

      const beforeSwap = getArtistAt(j - 1);
      const afterSwap = getArtistAt(j + 1);

      const safeAtJ = beforeSwap !== movableArtist && afterSwap !== movableArtist;
      const safeAtMovable =
        (movableIdx - 1 === j ? true : beforeMovable !== swapArtist) &&
        (movableIdx + 1 === j ? true : afterMovable !== swapArtist);

      if (safeAtJ && safeAtMovable) {
        const tmp = result[movableIdx]!;
        result[movableIdx] = result[j]!;
        result[j] = tmp;
        break;
      }
    }
  }

  return result;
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
