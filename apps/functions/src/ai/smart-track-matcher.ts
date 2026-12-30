import { normalizeSpotifyUri, PlaylistConfig, SearchResult } from '@smart-spotify-curator/shared';

import { AiCandidateTrack, extractPrimaryArtistKey } from '../domain/types.js';
import { SpotifyClient } from '../spotify/spotify-client.js';
import { AiTrackSuggestion } from './gemini-curator-service.js';
import { GeminiDecisionVerifier } from './gemini-decision-verifier.js';

export const BANNED_TITLE_PATTERNS = [
  /\blive\b/i,
  /\bremix\b/i,
  /\bkaraoke\b/i,
  /\btribute\b/i,
  /\bradio edit\b/i,
  /\bcommentary\b/i,
  /\bsped up\b/i,
  /\bslowed\b/i,
  /\b8d audio\b/i
];

const MIN_DURATION_MS = 60_000;
const MIN_MATCH_SCORE = 0.45;
const HIGH_CONFIDENCE_MATCH_SCORE = 0.85;
const SEARCH_LIMIT = 5;
const BATCH_SIZE = 3;

export class SmartTrackMatcher {
  constructor(
    private readonly spotifyClient: Pick<SpotifyClient, 'search'>,
    private readonly decisionVerifier: Pick<GeminiDecisionVerifier, 'verifyTrackCandidate'>
  ) {}

  public async matchSuggestions(params: {
    blacklistedUris: ReadonlySet<string>;
    config: PlaylistConfig;
    existingUris: ReadonlySet<string>;
    initialArtistCounts: ReadonlyMap<string, number>;
    neededCount: number;
    playlistBrief: string;
    suggestions: readonly AiTrackSuggestion[];
  }): Promise<AiCandidateTrack[]> {
    const {
      blacklistedUris,
      config,
      existingUris,
      initialArtistCounts,
      neededCount,
      playlistBrief,
      suggestions
    } = params;

    if (neededCount <= 0 || suggestions.length === 0) return [];

    const matched: AiCandidateTrack[] = [];
    const foundUris = new Set<string>();
    const artistCounts = new Map<string, number>(initialArtistCounts);

    for (let i = 0; i < suggestions.length && matched.length < neededCount; i += BATCH_SIZE) {
      const batch = suggestions.slice(i, i + BATCH_SIZE);

      const batchResults = await Promise.all(
        batch.map(async (suggestion) => {
          const requestedArtistKey = extractPrimaryArtistKey(suggestion.artist);
          if (
            requestedArtistKey !== 'various artists' &&
            (artistCounts.get(requestedArtistKey) ?? 0) >= config.curationRules.maxTracksPerArtist
          ) {
            return null;
          }

          const query = `${suggestion.artist} ${suggestion.track}`;
          const candidates = await this.spotifyClient.search(query, 'track', SEARCH_LIMIT);

          let bestCandidate: null | SearchResult = null;
          let bestScore = -1;

          for (const candidate of candidates) {
            const norm = normalizeSpotifyUri(candidate.uri);
            if (existingUris.has(norm) || blacklistedUris.has(norm) || foundUris.has(norm)) {
              continue;
            }

            const score = scoreSpotifyCandidate(suggestion, candidate, {
              allowExplicit: config.curationRules.allowExplicit
            });
            if (score >= MIN_MATCH_SCORE && score > bestScore) {
              bestScore = score;
              bestCandidate = candidate;
            }
          }

          if (!bestCandidate) return null;
          return { bestCandidate, bestScore, suggestion };
        })
      );

      for (const item of batchResults) {
        if (!item || matched.length >= neededCount) continue;

        const { bestCandidate, bestScore, suggestion } = item;
        const normUri = normalizeSpotifyUri(bestCandidate.uri);
        if (foundUris.has(normUri)) continue;

        const artistKey = extractPrimaryArtistKey(bestCandidate.artist ?? suggestion.artist);
        if (
          artistKey !== 'various artists' &&
          (artistCounts.get(artistKey) ?? 0) >= config.curationRules.maxTracksPerArtist
        ) {
          continue;
        }

        let decisionConfidence: number | undefined;
        const shouldVerify =
          config.aiGeneration.enableDecisionVerification &&
          (config.aiGeneration.isInstrumentalOnly || bestScore < HIGH_CONFIDENCE_MATCH_SCORE);

        if (shouldVerify) {
          const verification = await this.decisionVerifier.verifyTrackCandidate({
            allowExplicit: config.curationRules.allowExplicit,
            candidate: bestCandidate,
            isInstrumentalOnly: config.aiGeneration.isInstrumentalOnly,
            playlistBrief,
            playlistName: config.name
          });
          if (!verification.accepted) {
            continue;
          }
          decisionConfidence = verification.confidence;
        }

        foundUris.add(normUri);
        if (artistKey !== 'various artists') {
          artistCounts.set(artistKey, (artistCounts.get(artistKey) ?? 0) + 1);
        }

        matched.push({
          addedAt: new Date(),
          artist: bestCandidate.artist ?? suggestion.artist,
          decisionConfidence,
          imageUrl: bestCandidate.imageUrl,
          name: bestCandidate.name,
          normalizedUri: normUri,
          popularity: bestCandidate.popularity ?? 0,
          primaryArtistKey: artistKey,
          reasoning: suggestion.reasoning,
          uri: bestCandidate.uri
        });
      }
    }

    return matched;
  }
}

export function scoreSpotifyCandidate(
  suggestion: Pick<AiTrackSuggestion, 'artist' | 'track'>,
  candidate: SearchResult,
  options: { allowExplicit: boolean; allowLiveOrRemix?: boolean }
): number {
  if (!options.allowExplicit && candidate.explicit === true) {
    return -1;
  }

  if (
    candidate.durationMs !== undefined &&
    candidate.durationMs > 0 &&
    candidate.durationMs < MIN_DURATION_MS
  ) {
    return -1;
  }

  if (!options.allowLiveOrRemix) {
    const title = candidate.name;
    const requestedHasBanned = BANNED_TITLE_PATTERNS.some((pattern) =>
      pattern.test(suggestion.track)
    );
    if (!requestedHasBanned && BANNED_TITLE_PATTERNS.some((pattern) => pattern.test(title))) {
      return -1;
    }
  }

  const artistScore = tokenOverlap(suggestion.artist, candidate.artist ?? '');
  const titleScore = tokenOverlap(suggestion.track, candidate.name);

  return Math.round((artistScore * 0.6 + titleScore * 0.4) * 100) / 100;
}

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .filter((token) => token.length > 0);
}

function tokenOverlap(expected: string, actual: string): number {
  const aTokens = tokenize(expected);
  const bTokens = new Set(tokenize(actual));
  if (aTokens.length === 0 || bTokens.size === 0) return 0;

  let hits = 0;
  for (const token of aTokens) {
    if (bTokens.has(token)) hits += 1;
  }
  return hits / aTokens.length;
}
