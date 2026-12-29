import { CallableRequest } from 'firebase-functions/v2/https';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { saveTokensMock, upsertProfileMock } = vi.hoisted(() => ({
  saveTokensMock: vi.fn(),
  upsertProfileMock: vi.fn()
}));

vi.mock('../../src/repositories/user-repository.js', () => ({
  UserRepository: {
    upsertProfile: upsertProfileMock
  }
}));

vi.mock('../../src/repositories/secrets-repository.js', () => ({
  SecretsRepository: {
    saveTokens: saveTokensMock
  }
}));

import { createAuthenticateWithSpotify } from '../../src/auth/authenticate-with-spotify.js';
import { resetEnvCacheForTests } from '../../src/infra/env.js';

describe('authenticateWithSpotify', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetEnvCacheForTests();
    process.env.SPOTIFY_CLIENT_ID = 'client-123';
    process.env.ALLOWED_SPOTIFY_IDS = '21kjx4nrep4cwzkiuwbzj5l4y';
  });

  it('rejects non-allowlisted Spotify user with permission-denied and writes nothing to Firestore', async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            access_token: 'at_1',
            expires_in: 3600,
            refresh_token: 'rt_1',
            token_type: 'Bearer'
          }),
          { status: 200 }
        )
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            display_name: 'Intruder',
            email: 'intruder@example.com',
            id: 'unauthorized_user',
            images: [],
            product: 'premium'
          }),
          { status: 200 }
        )
      );

    const { runner } = createAuthenticateWithSpotify({
      createCustomToken: async () => 'custom-token',
      fetchImpl: fetchMock
    });

    await expect(
      runner({
        data: {
          code: 'auth_code',
          codeVerifier: 'v'.repeat(64),
          redirectUri: 'http://127.0.0.1:8000/callback'
        }
      } as CallableRequest<unknown>)
    ).rejects.toMatchObject({ code: 'permission-denied' });

    expect(upsertProfileMock).not.toHaveBeenCalled();
    expect(saveTokensMock).not.toHaveBeenCalled();
  });

  it('authenticates allowlisted Spotify user, persists profile/tokens, and mints allowed custom token', async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            access_token: 'at_ok',
            expires_in: 3600,
            refresh_token: 'rt_ok',
            token_type: 'Bearer'
          }),
          { status: 200 }
        )
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            display_name: 'Tommaso',
            email: 'tommaso@example.com',
            id: '21kjx4nrep4cwzkiuwbzj5l4y',
            images: [{ url: 'https://i.scdn.co/image/avatar' }],
            product: 'premium'
          }),
          { status: 200 }
        )
      );

    const createCustomTokenMock = vi.fn().mockResolvedValue('firebase-custom-token');
    const { runner } = createAuthenticateWithSpotify({
      createCustomToken: createCustomTokenMock,
      fetchImpl: fetchMock
    });

    const result = await runner({
      data: {
        code: 'auth_code',
        codeVerifier: 'v'.repeat(64),
        redirectUri: 'http://127.0.0.1:8000/callback'
      }
    } as CallableRequest<unknown>);

    expect(result.uid).toBe('spotify_21kjx4nrep4cwzkiuwbzj5l4y');
    expect(result.customToken).toBe('firebase-custom-token');
    expect(createCustomTokenMock).toHaveBeenCalledWith('spotify_21kjx4nrep4cwzkiuwbzj5l4y', {
      allowed: true,
      spotifyId: '21kjx4nrep4cwzkiuwbzj5l4y'
    });
    expect(upsertProfileMock).toHaveBeenCalledTimes(1);
    expect(saveTokensMock).toHaveBeenCalledTimes(1);
  });
});
