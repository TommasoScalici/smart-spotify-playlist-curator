import { CallableRequest, HttpsError } from 'firebase-functions/v2/https';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';

import { createCallable } from '../../src/rpc/create-callable.js';
import { SpotifyApiError } from '../../src/spotify/spotify-errors.js';

describe('createCallable', () => {
  it('rejects unauthenticated requests with unauthenticated', async () => {
    const { runner } = createCallable({
      handler: async () => ({ ok: true })
    });

    await expect(runner({ data: {} } as CallableRequest<unknown>)).rejects.toMatchObject({
      code: 'unauthenticated'
    });
  });

  it('rejects requests missing allowed=true claim with permission-denied', async () => {
    const { runner } = createCallable({
      handler: async () => ({ ok: true })
    });

    await expect(
      runner({
        auth: { token: { allowed: false }, uid: 'spotify_123' },
        data: {}
      } as unknown as CallableRequest<unknown>)
    ).rejects.toMatchObject({ code: 'permission-denied' });
  });

  it('preserves HttpsError(not-found) without converting to internal', async () => {
    const { runner } = createCallable({
      handler: async () => {
        throw new HttpsError('not-found', 'Track not found.');
      },
      inputSchema: z.object({ id: z.string() })
    });

    await expect(
      runner({
        auth: { token: { allowed: true }, uid: 'spotify_123' },
        data: { id: '1' }
      } as unknown as CallableRequest<unknown>)
    ).rejects.toMatchObject({ code: 'not-found' });
  });

  it('maps SpotifyApiError(429) to resource-exhausted', async () => {
    const { runner } = createCallable({
      handler: async () => {
        throw new SpotifyApiError(429, 'Too many requests', 5);
      }
    });

    await expect(
      runner({
        auth: { token: { allowed: true }, uid: 'spotify_123' },
        data: {}
      } as unknown as CallableRequest<unknown>)
    ).rejects.toMatchObject({ code: 'resource-exhausted' });
  });
});
