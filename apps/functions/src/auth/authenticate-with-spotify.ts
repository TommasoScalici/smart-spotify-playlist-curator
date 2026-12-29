import {
  AuthenticateWithSpotifyRequest,
  AuthenticateWithSpotifyRequestSchema,
  AuthenticateWithSpotifyResponse,
  AuthenticateWithSpotifyResponseSchema,
  SpotifyUserProfile
} from '@smart-spotify-curator/shared';
import { HttpsError } from 'firebase-functions/v2/https';

import { getAllowedSpotifyIds, getEnv } from '../infra/env.js';
import { auth } from '../infra/firebase.js';
import { SecretsRepository } from '../repositories/secrets-repository.js';
import { UserRepository } from '../repositories/user-repository.js';
import { createCallable } from '../rpc/create-callable.js';
import { SpotifyClient } from '../spotify/spotify-client.js';
import { SpotifyHttpClient } from '../spotify/spotify-http-client.js';
import { exchangePkceCode } from '../spotify/spotify-oauth.js';

export interface AuthenticateDeps {
  createCustomToken?: (uid: string, claims: Record<string, unknown>) => Promise<string>;
  fetchImpl?: typeof fetch;
}

export function createAuthenticateWithSpotify(deps: AuthenticateDeps = {}) {
  return createCallable<AuthenticateWithSpotifyRequest, AuthenticateWithSpotifyResponse>({
    handler: async (input) => {
      const { SPOTIFY_CLIENT_ID } = getEnv();
      const allowedIds = getAllowedSpotifyIds();

      const tokens = await exchangePkceCode({
        clientId: SPOTIFY_CLIENT_ID,
        code: input.code,
        codeVerifier: input.codeVerifier,
        fetchImpl: deps.fetchImpl,
        redirectUri: input.redirectUri
      });

      const spotifyClient = new SpotifyClient(
        new SpotifyHttpClient(
          {
            forceRefresh: async () => tokens.access_token,
            getAccessToken: async () => tokens.access_token
          },
          { fetchImpl: deps.fetchImpl }
        )
      );

      const me = await spotifyClient.getMe();
      if (!allowedIds.has(me.id.toLowerCase())) {
        throw new HttpsError(
          'permission-denied',
          `Spotify account "${me.id}" is not in the personal allowlist.`
        );
      }

      const uid = `spotify_${me.id}`;
      const nowIso = new Date().toISOString();

      const profile: SpotifyUserProfile = {
        avatarUrl: me.images[0]?.url ?? null,
        displayName: me.display_name,
        email: me.email ?? null,
        lastLoginAt: nowIso,
        product: me.product,
        spotifyId: me.id
      };

      const mintToken = deps.createCustomToken ?? ((u, c) => auth.createCustomToken(u, c));
      const customToken = await mintToken(uid, {
        allowed: true,
        spotifyId: me.id
      });

      await UserRepository.upsertProfile(uid, profile);

      if (tokens.refresh_token) {
        await SecretsRepository.saveTokens(uid, {
          accessToken: tokens.access_token,
          expiresAt: new Date(Date.now() + tokens.expires_in * 1000).toISOString(),
          refreshToken: tokens.refresh_token,
          updatedAt: nowIso
        });
      }

      return {
        customToken,
        profile,
        uid
      };
    },
    inputSchema: AuthenticateWithSpotifyRequestSchema,
    options: {
      cors: true,
      invoker: 'public',
      secrets: ['SPOTIFY_CLIENT_ID', 'ALLOWED_SPOTIFY_IDS']
    },
    outputSchema: AuthenticateWithSpotifyResponseSchema,
    requireAuth: false
  });
}

export const authenticateWithSpotify = createAuthenticateWithSpotify().callable;
