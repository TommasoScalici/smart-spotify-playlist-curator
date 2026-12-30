import {
  type ApplyCurationRequest,
  ApplyCurationRequestSchema,
  type ApplyCurationResponse,
  ApplyCurationResponseSchema,
  type AuthenticateWithSpotifyRequest,
  AuthenticateWithSpotifyRequestSchema,
  type AuthenticateWithSpotifyResponse,
  AuthenticateWithSpotifyResponseSchema,
  type CurationEstimate,
  CurationEstimateSchema,
  type GetPlaylistOverviewRequest,
  GetPlaylistOverviewRequestSchema,
  type GetTrackDetailsRequest,
  GetTrackDetailsRequestSchema,
  type GetUserPlaylistsResponse,
  GetUserPlaylistsResponseSchema,
  type PlaylistHealth,
  PlaylistHealthSchema,
  type QuickCleanupRequest,
  QuickCleanupRequestSchema,
  type QuickCleanupResponse,
  QuickCleanupResponseSchema,
  type SearchResult,
  SearchResultSchema,
  type SearchSpotifyRequest,
  SearchSpotifyRequestSchema,
  type SearchSpotifyResponse,
  SearchSpotifyResponseSchema,
  type SimulateCurationRequest,
  SimulateCurationRequestSchema,
  type SuggestReferenceArtistsRequest,
  SuggestReferenceArtistsRequestSchema,
  type SuggestReferenceArtistsResponse,
  SuggestReferenceArtistsResponseSchema
} from '@smart-spotify-curator/shared';
import { httpsCallable } from 'firebase/functions';
import { type ZodType } from 'zod';

import { functions } from '@/lib/firebase';

async function callFunction<TReq, TRes>(
  name: string,
  payload: TReq,
  resSchema: ZodType<TRes>,
  reqSchema?: ZodType<TReq>
): Promise<TRes> {
  const validatedPayload = reqSchema ? reqSchema.parse(payload) : payload;
  const callable = httpsCallable<TReq, unknown>(functions, name);
  const result = await callable(validatedPayload);
  return resSchema.parse(result.data);
}

export const rpcClient = {
  applyCuration(input: ApplyCurationRequest): Promise<ApplyCurationResponse> {
    return callFunction(
      'applyCuration',
      input,
      ApplyCurationResponseSchema,
      ApplyCurationRequestSchema
    );
  },

  authenticateWithSpotify(
    input: AuthenticateWithSpotifyRequest
  ): Promise<AuthenticateWithSpotifyResponse> {
    return callFunction(
      'authenticateWithSpotify',
      input,
      AuthenticateWithSpotifyResponseSchema,
      AuthenticateWithSpotifyRequestSchema
    );
  },

  getPlaylistOverview(input: GetPlaylistOverviewRequest): Promise<PlaylistHealth> {
    return callFunction(
      'getPlaylistOverview',
      input,
      PlaylistHealthSchema,
      GetPlaylistOverviewRequestSchema
    );
  },

  getTrackDetails(input: GetTrackDetailsRequest): Promise<SearchResult> {
    return callFunction('getTrackDetails', input, SearchResultSchema, GetTrackDetailsRequestSchema);
  },

  getUserPlaylists(): Promise<GetUserPlaylistsResponse> {
    return callFunction('getUserPlaylists', undefined, GetUserPlaylistsResponseSchema);
  },

  quickCleanup(input: QuickCleanupRequest): Promise<QuickCleanupResponse> {
    return callFunction(
      'quickCleanup',
      input,
      QuickCleanupResponseSchema,
      QuickCleanupRequestSchema
    );
  },

  searchSpotify(input: SearchSpotifyRequest): Promise<SearchSpotifyResponse> {
    return callFunction(
      'searchSpotify',
      input,
      SearchSpotifyResponseSchema,
      SearchSpotifyRequestSchema
    );
  },

  simulateCuration(input: SimulateCurationRequest): Promise<CurationEstimate> {
    return callFunction(
      'simulateCuration',
      input,
      CurationEstimateSchema,
      SimulateCurationRequestSchema
    );
  },

  suggestReferenceArtists(
    input: SuggestReferenceArtistsRequest
  ): Promise<SuggestReferenceArtistsResponse> {
    return callFunction(
      'suggestReferenceArtists',
      input,
      SuggestReferenceArtistsResponseSchema,
      SuggestReferenceArtistsRequestSchema
    );
  }
};
