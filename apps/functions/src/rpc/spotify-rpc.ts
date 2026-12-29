import {
  GetTrackDetailsRequest,
  GetTrackDetailsRequestSchema,
  GetUserPlaylistsResponse,
  GetUserPlaylistsResponseSchema,
  SearchResult,
  SearchResultSchema,
  SearchSpotifyRequest,
  SearchSpotifyRequestSchema,
  SearchSpotifyResponse,
  SearchSpotifyResponseSchema
} from '@smart-spotify-curator/shared';
import { CallableOptions, HttpsError } from 'firebase-functions/v2/https';

import { SecretsRepository } from '../repositories/secrets-repository.js';
import { createCallable } from './create-callable.js';

const SPOTIFY_CALLABLE_OPTIONS: CallableOptions = {
  maxInstances: 10,
  secrets: ['SPOTIFY_CLIENT_ID', 'ALLOWED_SPOTIFY_IDS'],
  timeoutSeconds: 30
};

export const getUserPlaylists = createCallable<void, GetUserPlaylistsResponse>({
  handler: async (_input, { uid }) => {
    const playlists = await SecretsRepository.withAuthorizedSpotifyClient(uid, (client) =>
      client.getUserPlaylists()
    );
    return { playlists };
  },
  options: SPOTIFY_CALLABLE_OPTIONS,
  outputSchema: GetUserPlaylistsResponseSchema
}).callable;

export const searchSpotify = createCallable<SearchSpotifyRequest, SearchSpotifyResponse>({
  handler: async (input, { uid }) => {
    const results = await SecretsRepository.withAuthorizedSpotifyClient(uid, async (client) => {
      if (input.type === 'playlist') {
        const all = await client.getUserPlaylists();
        const q = input.query.toLowerCase();
        return all
          .filter(
            (playlist) =>
              playlist.name.toLowerCase().includes(q) ||
              playlist.description?.toLowerCase().includes(q)
          )
          .slice(0, input.limit);
      }

      return client.search(input.query, input.type, input.limit);
    });

    return { results };
  },
  inputSchema: SearchSpotifyRequestSchema,
  options: SPOTIFY_CALLABLE_OPTIONS,
  outputSchema: SearchSpotifyResponseSchema
}).callable;

export const getTrackDetails = createCallable<GetTrackDetailsRequest, SearchResult>({
  handler: async (input, { uid }) => {
    const track = await SecretsRepository.withAuthorizedSpotifyClient(uid, (client) =>
      client.getTrack(input.trackUri)
    );
    if (!track) {
      throw new HttpsError('not-found', 'Track not found.');
    }
    return track;
  },
  inputSchema: GetTrackDetailsRequestSchema,
  options: SPOTIFY_CALLABLE_OPTIONS,
  outputSchema: SearchResultSchema
}).callable;
