import { normalizeSpotifyUri } from '@smart-spotify-curator/shared';

export interface AtomicBatchPlan {
  appendBatches: string[][];
  estimatedSpotifyWrites: number;
  firstBatch: string[];
  mode: 'full_shuffle';
}

export interface ReorderMove {
  insertBefore: number;
  rangeLength: number;
  rangeStart: number;
}

export interface SmartDiffPlan {
  estimatedSpotifyWrites: number;
  mode: 'smart_diff';
  moves: ReorderMove[];
  urisToAdd: string[];
  urisToRemove: string[];
}

/**
 * Pure in-memory simulator implementing exact Spotify DELETE + POST + PUT /items semantics.
 */
export function applySmartDiffPlanInMemory(
  currentUris: readonly string[],
  plan: SmartDiffPlan
): string[] {
  const removeSet = new Set(plan.urisToRemove.map((u) => normalizeSpotifyUri(u)));
  const state = currentUris.filter((u) => !removeSet.has(normalizeSpotifyUri(u)));
  state.push(...plan.urisToAdd);

  for (const move of plan.moves) {
    const moved = state.splice(move.rangeStart, move.rangeLength);
    const dest =
      move.rangeStart < move.insertBefore
        ? move.insertBefore - move.rangeLength
        : move.insertBefore;
    state.splice(dest, 0, ...moved);
  }

  return state;
}

/**
 * Plans an atomic 100-track batch replacement for `full_shuffle` mode.
 */
export function planAtomicBatchUpdate(targetUris: readonly string[]): AtomicBatchPlan {
  const uniqueTarget = deduplicateUris(targetUris);
  const firstBatch = uniqueTarget.slice(0, 100);
  const appendBatches: string[][] = [];

  for (let i = 100; i < uniqueTarget.length; i += 100) {
    appendBatches.push(uniqueTarget.slice(i, i + 100));
  }

  return {
    appendBatches,
    estimatedSpotifyWrites: 1 + appendBatches.length,
    firstBatch,
    mode: 'full_shuffle'
  };
}

/**
 * Computes an optimal Longest Increasing Subsequence (LIS) diff plan
 * that minimizes Spotify `PUT /items` reorder calls while preserving `added_at` dates.
 */
export function planSmartDiffUpdate(
  currentUris: readonly string[],
  targetUris: readonly string[]
): SmartDiffPlan {
  const uniqueTarget = deduplicateUris(targetUris);
  const targetIndex = new Map<string, number>();
  uniqueTarget.forEach((uri, idx) => {
    targetIndex.set(normalizeSpotifyUri(uri), idx);
  });

  const currentCounts = new Map<string, number>();
  for (const uri of currentUris) {
    const norm = normalizeSpotifyUri(uri);
    currentCounts.set(norm, (currentCounts.get(norm) ?? 0) + 1);
  }

  // Spotify DELETE /items deletes ALL occurrences of a URI, so any URI not in target
  // OR duplicated in currentUris is removed cleanly and re-added once if needed.
  const removeSet = new Set<string>();
  const urisToRemove: string[] = [];
  for (const uri of currentUris) {
    const norm = normalizeSpotifyUri(uri);
    if (removeSet.has(norm)) continue;

    const count = currentCounts.get(norm) ?? 0;
    if (!targetIndex.has(norm) || count > 1) {
      removeSet.add(norm);
      urisToRemove.push(uri);
    }
  }

  const afterRemovals = currentUris.filter((uri) => !removeSet.has(normalizeSpotifyUri(uri)));
  const survivingSet = new Set(afterRemovals.map((uri) => normalizeSpotifyUri(uri)));

  const urisToAdd = uniqueTarget.filter((uri) => !survivingSet.has(normalizeSpotifyUri(uri)));
  const working = [...afterRemovals, ...urisToAdd];

  // Compute Longest Increasing Subsequence of target indices inside `working`
  const workingIndices = working.map((uri) => targetIndex.get(normalizeSpotifyUri(uri))!);
  const lisPositions = longestIncreasingSubsequenceIndices(workingIndices);
  const fixedSet = new Set<string>(lisPositions.map((pos) => normalizeSpotifyUri(working[pos]!)));

  // Move each non-fixed element right after its preceding target element
  const moves: ReorderMove[] = [];
  for (let t = 0; t < uniqueTarget.length; t++) {
    const targetUri = uniqueTarget[t]!;
    const targetNorm = normalizeSpotifyUri(targetUri);
    if (fixedSet.has(targetNorm)) continue;

    const fromIdx = working.findIndex((u) => normalizeSpotifyUri(u) === targetNorm);
    const desiredPos =
      t === 0
        ? 0
        : working.findIndex(
            (u) => normalizeSpotifyUri(u) === normalizeSpotifyUri(uniqueTarget[t - 1]!)
          ) + 1;

    if (fromIdx !== desiredPos && !(fromIdx < desiredPos && fromIdx + 1 === desiredPos)) {
      moves.push({
        insertBefore: desiredPos,
        rangeLength: 1,
        rangeStart: fromIdx
      });

      const [moved] = working.splice(fromIdx, 1);
      const dest = fromIdx < desiredPos ? desiredPos - 1 : desiredPos;
      working.splice(dest, 0, moved!);
    }

    fixedSet.add(targetNorm);
  }

  const removeWrites = urisToRemove.length > 0 ? Math.ceil(urisToRemove.length / 100) : 0;
  const addWrites = urisToAdd.length > 0 ? Math.ceil(urisToAdd.length / 100) : 0;
  const estimatedSpotifyWrites = removeWrites + addWrites + moves.length;

  return {
    estimatedSpotifyWrites,
    mode: 'smart_diff',
    moves,
    urisToAdd,
    urisToRemove
  };
}

function deduplicateUris(uris: readonly string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const uri of uris) {
    const norm = normalizeSpotifyUri(uri);
    if (!seen.has(norm)) {
      seen.add(norm);
      result.push(uri);
    }
  }
  return result;
}

/**
 * Returns the indices inside `sequence` forming a strictly increasing Longest Increasing Subsequence.
 */
function longestIncreasingSubsequenceIndices(sequence: readonly number[]): number[] {
  if (sequence.length === 0) return [];

  const tails: number[] = [];
  const prev = new Array<number>(sequence.length).fill(-1);

  for (let i = 0; i < sequence.length; i++) {
    const val = sequence[i]!;
    let lo = 0;
    let hi = tails.length;

    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (sequence[tails[mid]!]! < val) {
        lo = mid + 1;
      } else {
        hi = mid;
      }
    }

    if (lo > 0) {
      prev[i] = tails[lo - 1]!;
    }
    tails[lo] = i;
  }

  const result: number[] = [];
  let k = tails[tails.length - 1]!;
  while (k !== -1) {
    result.push(k);
    k = prev[k]!;
  }
  result.reverse();
  return result;
}
