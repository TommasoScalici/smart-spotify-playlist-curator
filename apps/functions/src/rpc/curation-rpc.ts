import {
  ApplyCurationRequest,
  ApplyCurationRequestSchema,
  ApplyCurationResponse,
  ApplyCurationResponseSchema,
  CurationEstimate,
  CurationEstimateSchema,
  GetPlaylistOverviewRequest,
  GetPlaylistOverviewRequestSchema,
  PlaylistHealth,
  PlaylistHealthSchema,
  QuickCleanupRequest,
  QuickCleanupRequestSchema,
  QuickCleanupResponse,
  QuickCleanupResponseSchema,
  SearchResult,
  SimulateCurationRequest,
  SimulateCurationRequestSchema,
  SuggestReferenceArtistsRequest,
  SuggestReferenceArtistsRequestSchema,
  SuggestReferenceArtistsResponse,
  SuggestReferenceArtistsResponseSchema
} from '@smart-spotify-curator/shared';

import { GeminiCuratorService } from '../ai/gemini-curator-service.js';
import { CurationOrchestrator } from '../orchestrator/curation-orchestrator.js';
import { SecretsRepository } from '../repositories/secrets-repository.js';
import { createCallable } from './create-callable.js';

const BASE_SECRETS = ['SPOTIFY_CLIENT_ID', 'ALLOWED_SPOTIFY_IDS'];
const AI_SECRETS = [...BASE_SECRETS, 'GOOGLE_AI_API_KEY'];

const orchestrator = new CurationOrchestrator();

export const getPlaylistOverview = createCallable<GetPlaylistOverviewRequest, PlaylistHealth>({
  handler: (input, { uid }) => orchestrator.getPlaylistOverview(uid, input.playlistId),
  inputSchema: GetPlaylistOverviewRequestSchema,
  options: {
    maxInstances: 10,
    secrets: BASE_SECRETS,
    timeoutSeconds: 60
  },
  outputSchema: PlaylistHealthSchema
}).callable;

export const simulateCuration = createCallable<SimulateCurationRequest, CurationEstimate>({
  handler: (input, { uid }) => orchestrator.simulateCuration(uid, input.playlistId),
  inputSchema: SimulateCurationRequestSchema,
  options: {
    memory: '512MiB',
    secrets: AI_SECRETS,
    timeoutSeconds: 180
  },
  outputSchema: CurationEstimateSchema
}).callable;

export const applyCuration = createCallable<ApplyCurationRequest, ApplyCurationResponse>({
  handler: (input, { uid }) => orchestrator.applyCuration(uid, input),
  inputSchema: ApplyCurationRequestSchema,
  options: {
    memory: '512MiB',
    secrets: BASE_SECRETS,
    timeoutSeconds: 300
  },
  outputSchema: ApplyCurationResponseSchema
}).callable;

export const quickCleanup = createCallable<QuickCleanupRequest, QuickCleanupResponse>({
  handler: (input, { uid }) => orchestrator.quickCleanup(uid, input.playlistId),
  inputSchema: QuickCleanupRequestSchema,
  options: {
    memory: '512MiB',
    secrets: BASE_SECRETS,
    timeoutSeconds: 180
  },
  outputSchema: QuickCleanupResponseSchema
}).callable;

export const suggestReferenceArtists = createCallable<
  SuggestReferenceArtistsRequest,
  SuggestReferenceArtistsResponse
>({
  handler: async (input, { uid }) => {
    const curator = new GeminiCuratorService();
    const excludedNames = new Set(
      input.excludedArtists.map((artist) => artist.trim().toLowerCase()).filter(Boolean)
    );

    const artists = await SecretsRepository.withAuthorizedSpotifyClient(uid, async (client) => {
      let playlistArtists: string[] = [];
      if (input.playlistId) {
        try {
          const items = await client.getPlaylistItems(input.playlistId);
          const counts = new Map<string, { count: number; name: string }>();
          for (const item of items) {
            if (item.isLocal || item.isEpisode) continue;
            const artistName = item.artist.trim();
            if (!artistName || artistName === 'Unknown') continue;
            const key = artistName.toLowerCase();
            const existing = counts.get(key);
            if (existing) {
              existing.count += 1;
            } else {
              counts.set(key, { count: 1, name: artistName });
            }
          }
          playlistArtists = Array.from(counts.values())
            .sort((a, b) => b.count - a.count)
            .slice(0, 20)
            .map((entry) => entry.name);
        } catch {
          playlistArtists = [];
        }
      }

      const oversampleCount = Math.min(Math.max(input.count * 2, 10), 15);
      const names = await curator.suggestReferenceArtists({
        count: oversampleCount,
        description: input.description,
        excludedArtists: input.excludedArtists,
        model: input.model,
        playlistArtists,
        playlistName: input.playlistName,
        vibePrompt: input.vibePrompt
      });

      const unique = new Map<string, SearchResult>();
      for (const candidateName of names) {
        if (unique.size >= input.count) break;
        if (excludedNames.has(candidateName.trim().toLowerCase())) continue;

        const matches = await client.search(candidateName, 'artist', 3);
        const picked = pickBestArtistMatch(candidateName, matches);
        if (!picked) continue;
        if (excludedNames.has(picked.name.trim().toLowerCase())) continue;
        if (!unique.has(picked.uri)) {
          unique.set(picked.uri, picked);
        }
      }

      return Array.from(unique.values()).slice(0, input.count);
    });

    return { artists };
  },
  inputSchema: SuggestReferenceArtistsRequestSchema,
  options: {
    secrets: AI_SECRETS,
    timeoutSeconds: 60
  },
  outputSchema: SuggestReferenceArtistsResponseSchema
}).callable;

function pickBestArtistMatch(
  queryName: string,
  matches: readonly SearchResult[]
): null | SearchResult {
  if (matches.length === 0) return null;
  const target = queryName.trim().toLowerCase();
  const exact = matches.find((m) => m.name.trim().toLowerCase() === target);
  if (exact) return exact;
  const partial = matches.find((m) => {
    const candidate = m.name.trim().toLowerCase();
    return candidate.includes(target) || target.includes(candidate);
  });
  return partial ?? matches[0] ?? null;
}
