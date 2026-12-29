import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod';

import { SpotifyApiError } from '../../src/spotify/spotify-errors.js';
import { SpotifyHttpClient, TokenProvider } from '../../src/spotify/spotify-http-client.js';

const OkSchema = z.object({ ok: z.boolean() });

function makeTokenProvider(): { forceRefreshCalls: number } & TokenProvider {
  let token = 'initial-token';
  const provider = {
    forceRefresh: async () => {
      provider.forceRefreshCalls += 1;
      token = 'refreshed-token';
      return token;
    },
    forceRefreshCalls: 0,
    getAccessToken: async () => token
  };
  return provider;
}

describe('SpotifyHttpClient', () => {
  it('retries once on 401 after calling forceRefresh()', async () => {
    const provider = makeTokenProvider();
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(new Response('Unauthorized', { status: 401 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ ok: true }), { status: 200 }));

    const client = new SpotifyHttpClient(provider, {
      fetchImpl: fetchMock,
      sleep: async () => {}
    });

    const result = await client.request('/me', { schema: OkSchema });
    expect(result).toEqual({ ok: true });
    expect(provider.forceRefreshCalls).toBe(1);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('retries on 429 respecting Retry-After header', async () => {
    const provider = makeTokenProvider();
    const sleepCalls: number[] = [];
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        new Response('Rate limited', {
          headers: { 'retry-after': '3' },
          status: 429
        })
      )
      .mockResolvedValueOnce(new Response(JSON.stringify({ ok: true }), { status: 200 }));

    const client = new SpotifyHttpClient(provider, {
      fetchImpl: fetchMock,
      sleep: async (ms) => {
        sleepCalls.push(ms);
      }
    });

    const result = await client.request('/me', { schema: OkSchema });
    expect(result).toEqual({ ok: true });
    expect(sleepCalls).toContain(3000);
  });

  it('retries on 503 and succeeds when server recovers', async () => {
    const provider = makeTokenProvider();
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(new Response('Service Unavailable', { status: 503 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ ok: true }), { status: 200 }));

    const client = new SpotifyHttpClient(provider, {
      fetchImpl: fetchMock,
      sleep: async () => {}
    });

    const result = await client.request('/me', { schema: OkSchema });
    expect(result).toEqual({ ok: true });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('throws SpotifyApiError immediately on 404 without retrying', async () => {
    const provider = makeTokenProvider();
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValue(new Response('Not Found', { status: 404 }));

    const client = new SpotifyHttpClient(provider, {
      fetchImpl: fetchMock,
      sleep: async () => {}
    });

    await expect(client.request('/tracks/missing', { schema: OkSchema })).rejects.toThrowError(
      SpotifyApiError
    );
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
