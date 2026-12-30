import {
  AddedTrackDiff,
  CurationDiff,
  CurationEstimate,
  KeptMandatoryTrack,
  MandatoryTrack,
  normalizeSpotifyUri,
  RemovalReason,
  RemovedTrackDiff,
  TrackItem
} from '@smart-spotify-curator/shared';

import { AiCandidateTrack, DomainTrack } from './types.js';

export interface CalculatedDiffResult {
  breakdown: CurationEstimate['breakdown'];
  diff: CurationDiff;
}

export interface CalculateDiffParams {
  aiTracks: readonly AiCandidateTrack[];
  currentTracks: readonly TrackItem[];
  estimatedSpotifyWrites: number;
  finalTrackUris: readonly string[];
  initialRemovalReasons: ReadonlyMap<string, RemovalReason>;
  mandatoryTracks: readonly MandatoryTrack[];
  survivingTracks: readonly DomainTrack[];
  targetTotalTracks: number;
}

/**
 * Computes the exact curation diff and category breakdown while preserving
 * initial removal reasons across post-simulation user exclusions.
 */
export function calculateCurationDiff(params: CalculateDiffParams): CalculatedDiffResult {
  const {
    aiTracks,
    currentTracks,
    estimatedSpotifyWrites,
    finalTrackUris,
    initialRemovalReasons,
    mandatoryTracks,
    survivingTracks,
    targetTotalTracks
  } = params;

  const finalSet = new Set(finalTrackUris.map((u) => normalizeSpotifyUri(u)));
  const currentSet = new Set(currentTracks.map((t) => normalizeSpotifyUri(t.uri)));
  const survivorSet = new Set(survivingTracks.map((t) => t.normalizedUri));

  const aiMap = new Map<string, AiCandidateTrack>();
  for (const aiTrack of aiTracks) {
    aiMap.set(aiTrack.normalizedUri, aiTrack);
  }

  const mandatoryMap = new Map<string, MandatoryTrack>();
  for (const vip of mandatoryTracks) {
    mandatoryMap.set(normalizeSpotifyUri(vip.uri), vip);
  }

  const currentMetaMap = new Map<string, TrackItem>();
  for (const item of currentTracks) {
    const norm = normalizeSpotifyUri(item.uri);
    if (!currentMetaMap.has(norm)) {
      currentMetaMap.set(norm, item);
    }
  }

  // 1. Added tracks (in final playlist, not in original playlist)
  const added: AddedTrackDiff[] = [];
  for (const uri of finalTrackUris) {
    const norm = normalizeSpotifyUri(uri);
    if (currentSet.has(norm)) continue;

    const aiMatch = aiMap.get(norm);
    if (aiMatch) {
      added.push({
        artist: aiMatch.artist,
        decisionConfidence: aiMatch.decisionConfidence,
        imageUrl: aiMatch.imageUrl,
        name: aiMatch.name,
        reason: 'ai_suggestion',
        reasoning: aiMatch.reasoning,
        uri
      });
      continue;
    }

    const vipMatch = mandatoryMap.get(norm);
    if (vipMatch) {
      added.push({
        artist: vipMatch.artist ?? 'Unknown Artist',
        imageUrl: vipMatch.imageUrl,
        name: vipMatch.name ?? 'Unknown Track',
        reason: 'vip_readd',
        uri
      });
    }
  }

  // 2. Removed tracks (preserving exact counts for duplicates and original reasons)
  const currentCounts = new Map<string, number>();
  for (const t of currentTracks) {
    const norm = normalizeSpotifyUri(t.uri);
    currentCounts.set(norm, (currentCounts.get(norm) ?? 0) + 1);
  }

  const finalCounts = new Map<string, number>();
  for (const uri of finalTrackUris) {
    const norm = normalizeSpotifyUri(uri);
    finalCounts.set(norm, (finalCounts.get(norm) ?? 0) + 1);
  }

  const removed: RemovedTrackDiff[] = [];
  const processedRemovals = new Set<string>();

  for (const item of currentTracks) {
    const norm = normalizeSpotifyUri(item.uri);
    if (processedRemovals.has(norm)) continue;
    processedRemovals.add(norm);

    const origCount = currentCounts.get(norm) ?? 0;
    const finalCount = finalCounts.get(norm) ?? 0;
    const removedCount = Math.max(0, origCount - finalCount);
    if (removedCount === 0) continue;

    const resolvedReason: RemovalReason =
      initialRemovalReasons.get(norm) ?? (survivorSet.has(norm) ? 'size_limit' : 'other');

    for (let i = 0; i < removedCount; i++) {
      removed.push({
        artist: item.artist,
        imageUrl: item.imageUrl,
        name: item.name,
        reason: resolvedReason,
        uri: item.uri
      });
    }
  }

  // 3. Kept VIPs
  const keptMandatory: KeptMandatoryTrack[] = [];
  for (const vip of mandatoryTracks) {
    const norm = normalizeSpotifyUri(vip.uri);
    if (!finalSet.has(norm)) continue;

    const currentMeta = currentMetaMap.get(norm);
    keptMandatory.push({
      artist: vip.artist ?? currentMeta?.artist ?? 'Unknown Artist',
      imageUrl: vip.imageUrl ?? currentMeta?.imageUrl,
      name: vip.name ?? currentMeta?.name ?? 'Unknown Track',
      uri: vip.uri
    });
  }

  const breakdown: CurationEstimate['breakdown'] = {
    aiAdded: added.filter((t) => t.reason === 'ai_suggestion').length,
    artistLimit: removed.filter((t) => t.reason === 'artist_limit').length,
    duplicates: removed.filter((t) => t.reason === 'duplicate').length,
    expired: removed.filter((t) => t.reason === 'expired').length,
    sizeLimit: removed.filter((t) => t.reason === 'size_limit').length,
    unsupportedFormat: removed.filter((t) => t.reason === 'unsupported_format').length,
    vipReadded: added.filter((t) => t.reason === 'vip_readd').length
  };

  return {
    breakdown,
    diff: {
      added,
      keptMandatory,
      removed,
      stats: {
        current: currentTracks.length,
        estimatedSpotifyWrites,
        final: finalTrackUris.length,
        target: targetTotalTracks
      }
    }
  };
}
