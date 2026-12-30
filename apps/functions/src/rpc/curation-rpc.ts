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
    const names = await curator.suggestReferenceArtists({
      count: input.count,
      description: input.description,
      excludedArtists: input.excludedArtists,
      model: input.model,
      playlistName: input.playlistName,
      vibePrompt: input.vibePrompt
    });

    const artists = await SecretsRepository.withAuthorizedSpotifyClient(uid, async (client) => {
      const resolved = await Promise.all(
        names.map(async (name) => {
          const matches = await client.search(name, 'artist', 1);
          return matches[0] ?? null;
        })
      );

      const unique = new Map<string, SearchResult>();
      for (const artist of resolved) {
        if (artist && !unique.has(artist.uri)) {
          unique.set(artist.uri, artist);
        }
      }
      return Array.from(unique.values());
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
