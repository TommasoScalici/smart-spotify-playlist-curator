import { HttpsError } from 'firebase-functions/v2/https';
import { z } from 'zod';

import { getEnv } from '../infra/env.js';
import { db } from '../infra/firebase.js';
import { SpotifyClient } from '../spotify/spotify-client.js';
import { SpotifyHttpClient, TokenProvider } from '../spotify/spotify-http-client.js';
import { refreshPkceToken } from '../spotify/spotify-oauth.js';

const StoredSecretsSchema = z.object({
  accessToken: z.string(),
  expiresAt: z.iso.datetime(),
  refreshToken: z.string().min(1),
  updatedAt: z.iso.datetime()
});

export type StoredSpotifySecrets = z.infer<typeof StoredSecretsSchema>;

const FIVE_MINUTES_MS = 5 * 60 * 1000;

export const SecretsRepository = {
  async getTokens(uid: string): Promise<null | StoredSpotifySecrets> {
    const snap = await db.doc(`users/${uid}/secrets/spotify`).get();
    if (!snap.exists) return null;
    const parsed = StoredSecretsSchema.safeParse(snap.data());
    return parsed.success ? parsed.data : null;
  },

  async saveTokens(uid: string, tokens: StoredSpotifySecrets): Promise<void> {
    const validated = StoredSecretsSchema.parse(tokens);
    await db.doc(`users/${uid}/secrets/spotify`).set(validated, { merge: true });
  },

  async withAuthorizedSpotifyClient<T>(
    uid: string,
    fn: (client: SpotifyClient) => Promise<T>
  ): Promise<T> {
    const stored = await this.getTokens(uid);
    if (!stored) {
      throw new HttpsError('failed-precondition', 'Spotify session missing. Please sign in again.');
    }

    let currentAccessToken = stored.accessToken;
    let currentExpiresAtMs = new Date(stored.expiresAt).getTime();
    let currentRefreshToken = stored.refreshToken;
    let dirty = false;

    const refresh = async (): Promise<string> => {
      const { SPOTIFY_CLIENT_ID } = getEnv();
      const refreshed = await refreshPkceToken({
        clientId: SPOTIFY_CLIENT_ID,
        refreshToken: currentRefreshToken
      });

      currentAccessToken = refreshed.access_token;
      currentExpiresAtMs = Date.now() + refreshed.expires_in * 1000;
      if (refreshed.refresh_token) {
        currentRefreshToken = refreshed.refresh_token;
      }
      dirty = true;
      return currentAccessToken;
    };

    const tokenProvider: TokenProvider = {
      forceRefresh: refresh,
      getAccessToken: async () => {
        if (
          !currentAccessToken ||
          Number.isNaN(currentExpiresAtMs) ||
          currentExpiresAtMs - Date.now() <= FIVE_MINUTES_MS
        ) {
          return refresh();
        }
        return currentAccessToken;
      }
    };

    const client = new SpotifyClient(new SpotifyHttpClient(tokenProvider));

    try {
      return await fn(client);
    } finally {
      if (dirty) {
        await this.saveTokens(uid, {
          accessToken: currentAccessToken,
          expiresAt: new Date(currentExpiresAtMs).toISOString(),
          refreshToken: currentRefreshToken,
          updatedAt: new Date().toISOString()
        });
      }
    }
  }
};
