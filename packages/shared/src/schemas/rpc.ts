import { z } from 'zod';

import { DEFAULT_AI_MODEL, SPOTIFY_SEARCH_MAX_LIMIT } from '../constants.js';
import { CurationDiffSchema } from './curation.js';
import { AiModelSchema } from './playlist.js';
import {
  SearchResultSchema,
  SearchTypeSchema,
  SpotifyPlaylistUriSchema,
  SpotifyTrackUriSchema
} from './tracks.js';

export const SimulateCurationRequestSchema = z.object({
  playlistId: SpotifyPlaylistUriSchema
});

export type SimulateCurationRequest = z.infer<typeof SimulateCurationRequestSchema>;

export const ApplyCurationRequestSchema = z.object({
  bannedAiTrackUris: z.array(SpotifyTrackUriSchema).default([]),
  excludedAiTrackUris: z.array(SpotifyTrackUriSchema).default([]),
  planId: z.string().min(1),
  playlistId: SpotifyPlaylistUriSchema
});

export type ApplyCurationRequest = z.infer<typeof ApplyCurationRequestSchema>;

export const ApplyCurationResponseSchema = z.object({
  diff: CurationDiffSchema,
  runId: z.string().min(1),
  status: z.literal('completed')
});

export type ApplyCurationResponse = z.infer<typeof ApplyCurationResponseSchema>;

export const QuickCleanupRequestSchema = z.object({
  playlistId: SpotifyPlaylistUriSchema
});

export type QuickCleanupRequest = z.infer<typeof QuickCleanupRequestSchema>;

export const QuickCleanupResponseSchema = z.object({
  diff: CurationDiffSchema,
  runId: z.string().min(1),
  status: z.literal('completed')
});

export type QuickCleanupResponse = z.infer<typeof QuickCleanupResponseSchema>;

export const GetPlaylistOverviewRequestSchema = z.object({
  playlistId: SpotifyPlaylistUriSchema
});

export type GetPlaylistOverviewRequest = z.infer<typeof GetPlaylistOverviewRequestSchema>;

export const GetUserPlaylistsResponseSchema = z.object({
  playlists: z.array(SearchResultSchema)
});

export type GetUserPlaylistsResponse = z.infer<typeof GetUserPlaylistsResponseSchema>;

export const SearchSpotifyRequestSchema = z.object({
  limit: z.number().int().min(1).max(SPOTIFY_SEARCH_MAX_LIMIT).default(SPOTIFY_SEARCH_MAX_LIMIT),
  query: z.string().trim().min(1).max(200),
  type: SearchTypeSchema
});

export type SearchSpotifyRequest = z.infer<typeof SearchSpotifyRequestSchema>;

export const SearchSpotifyResponseSchema = z.object({
  results: z.array(SearchResultSchema)
});

export type SearchSpotifyResponse = z.infer<typeof SearchSpotifyResponseSchema>;

export const GetTrackDetailsRequestSchema = z.object({
  trackUri: SpotifyTrackUriSchema
});

export type GetTrackDetailsRequest = z.infer<typeof GetTrackDetailsRequestSchema>;

export const SuggestReferenceArtistsRequestSchema = z.object({
  count: z.number().int().min(1).max(10).default(5),
  description: z.string().max(1000).optional(),
  excludedArtists: z.array(z.string()).default([]),
  model: AiModelSchema.default(DEFAULT_AI_MODEL),
  playlistId: SpotifyPlaylistUriSchema.optional(),
  playlistName: z.string().min(1).max(200),
  vibePrompt: z.string().max(2000).optional()
});

export type SuggestReferenceArtistsRequest = z.infer<typeof SuggestReferenceArtistsRequestSchema>;

export const SuggestReferenceArtistsResponseSchema = z.object({
  artists: z.array(SearchResultSchema)
});

export type SuggestReferenceArtistsResponse = z.infer<typeof SuggestReferenceArtistsResponseSchema>;
