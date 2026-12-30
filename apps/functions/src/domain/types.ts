import { RemovalReason, RemovedTrackDiff } from '@smart-spotify-curator/shared';

export interface AiCandidateTrack {
  addedAt: Date;
  artist: string;
  decisionConfidence?: number;
  imageUrl?: string;
  name: string;
  normalizedUri: string;
  popularity: number;
  primaryArtistKey: string;
  reasoning: string;
  uri: string;
}

export interface CleanedTracksResult {
  hasEpisodes: boolean;
  hasLocalTracks: boolean;
  removalReasonMap: Map<string, RemovalReason>;
  removed: RemovedTrackDiff[];
  surviving: DomainTrack[];
}

export interface DomainTrack {
  album: string;
  artist: string;
  effectiveAddedAt: Date;
  imageUrl?: string;
  isVip: boolean;
  name: string;
  normalizedUri: string;
  popularity: number;
  primaryArtistKey: string;
  uri: string;
}

export function buildTrackSignature(name: string, artist: string): string {
  return `${cleanTrackTitle(name)}:${extractPrimaryArtistKey(artist)}`;
}

export function cleanTrackTitle(name: string): string {
  const normalized = name.toLowerCase().replace(/\s+/g, ' ').trim();
  const cleaned = normalized
    .replace(
      /\s*[-–]\s*(?:remastered(?:\s*\d+)?|remaster|single version|single|album version|radio edit|bonus track).*$/i,
      ''
    )
    .replace(
      /\s*\((?:remastered(?:\s*\d+)?|remaster|single version|single|album version|radio edit|bonus track)[^)]*\)/i,
      ''
    )
    .trim();
  return cleaned || normalized;
}

export function extractPrimaryArtistKey(artist: string): string {
  const normalized = artist.toLowerCase().replace(/\s+/g, ' ').trim();
  const primary = normalized.split(',')[0]?.split(/\s+(?:feat\.?|ft\.?)\s+/i)[0] ?? normalized;
  return primary.trim() || 'unknown';
}
