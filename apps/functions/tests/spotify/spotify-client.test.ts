import { describe, expect, it, vi } from 'vitest';

import { SpotifyClient } from '../../src/spotify/spotify-client.js';
import { SpotifyHttpClient } from '../../src/spotify/spotify-http-client.js';

function createClientWithMockFetch(fetchImpl: typeof fetch): SpotifyClient {
  const http = new SpotifyHttpClient(
    {
      forceRefresh: async () => 'token',
      getAccessToken: async () => 'token'
    },
    { fetchImpl, sleep: async () => {} }
  );
  return new SpotifyClient(http);
}

describe('SpotifyClient (2026 Personal Tier)', () => {
  it('paginates /playlists/{id}/items safely even with null/deleted items and parses both item and track', async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            items: [
              {
                added_at: '2026-12-01T00:00:00Z',
                item: {
                  album: { images: [], name: 'The Joy of Motion' },
                  artists: [{ name: 'Animals As Leaders' }],
                  duration_ms: 340000,
                  explicit: false,
                  name: 'Physical Education',
                  popularity: 62,
                  type: 'track',
                  uri: 'spotify:track:track1'
                }
              },
              { added_at: '2026-12-01T00:00:00Z', item: null },
              null
            ],
            limit: 50,
            next: 'next-page',
            offset: 0,
            total: 4
          }),
          { status: 200 }
        )
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            items: [
              {
                added_at: '2026-12-02T00:00:00Z',
                track: {
                  album: { images: [], name: 'Handmade Cities' },
                  artists: [{ name: 'Plini' }],
                  duration_ms: 280000,
                  explicit: false,
                  name: 'Electric Sunrise',
                  popularity: 58,
                  type: 'track',
                  uri: 'spotify:track:track2'
                }
              }
            ],
            limit: 50,
            next: null,
            offset: 3,
            total: 4
          }),
          { status: 200 }
        )
      );

    const client = createClientWithMockFetch(fetchMock);
    const items = await client.getPlaylistItems('spotify:playlist:abc123');

    expect(items).toHaveLength(2);
    expect(items[0]?.name).toBe('Physical Education');
    expect(items[1]?.name).toBe('Electric Sunrise');
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls[0]?.[0]).toContain('/playlists/abc123/items?limit=50&offset=0');
    expect(fetchMock.mock.calls[1]?.[0]).toContain('/playlists/abc123/items?limit=50&offset=3');
  });

  it('clamps search limit strictly to 10 even if caller passes 20 or 50', async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValue(new Response(JSON.stringify({ tracks: { items: [] } }), { status: 200 }));

    const client = createClientWithMockFetch(fetchMock);
    await client.search('Plini', 'track', 50);

    const calledUrl = String(fetchMock.mock.calls[0]?.[0]);
    expect(calledUrl).toContain('limit=10');
  });

  it('sends 2026 DELETE /playlists/{id}/items body with { items: [{ uri }] } in batches of 100', async () => {
    const fetchMock = vi.fn<typeof fetch>().mockImplementation(async () => {
      return new Response(JSON.stringify({ snapshot_id: 'snap_1' }), { status: 200 });
    });

    const client = createClientWithMockFetch(fetchMock);
    const uris = Array.from({ length: 120 }, (_, i) => `spotify:track:t${i}`);

    await client.removePlaylistItems('spotify:playlist:pl1', uris);

    expect(fetchMock).toHaveBeenCalledTimes(2);
    const firstBody = JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body));
    const secondBody = JSON.parse(String(fetchMock.mock.calls[1]?.[1]?.body));
    expect(firstBody.items).toHaveLength(100);
    expect(firstBody.items[0]).toEqual({ uri: 'spotify:track:t0' });
    expect(secondBody.items).toHaveLength(20);
  });

  it('replaces playlist items with PUT (first 100) + POST (overflow)', async () => {
    const fetchMock = vi.fn<typeof fetch>().mockImplementation(async () => {
      return new Response(JSON.stringify({ snapshot_id: 'snap_2' }), { status: 200 });
    });

    const client = createClientWithMockFetch(fetchMock);
    const uris = Array.from({ length: 130 }, (_, i) => `spotify:track:t${i}`);

    await client.replacePlaylistItems('spotify:playlist:pl2', uris);

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls[0]?.[1]?.method).toBe('PUT');
    expect(fetchMock.mock.calls[1]?.[1]?.method).toBe('POST');
    expect(JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body)).uris).toHaveLength(100);
    expect(JSON.parse(String(fetchMock.mock.calls[1]?.[1]?.body)).uris).toHaveLength(30);
  });

  it('returns null from getTrack when Spotify returns 404', async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValue(new Response('Not found', { status: 404 }));

    const client = createClientWithMockFetch(fetchMock);
    const track = await client.getTrack('spotify:track:missing');
    expect(track).toBeNull();
  });
});
