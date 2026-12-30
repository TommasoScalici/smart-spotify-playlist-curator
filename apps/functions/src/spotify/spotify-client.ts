import {
  extractSpotifyId,
  SearchResult,
  SearchType,
  SPOTIFY_SEARCH_MAX_LIMIT,
  TrackItem
} from '@smart-spotify-curator/shared';

import { SpotifyApiError } from './spotify-errors.js';
import { SpotifyHttpClient } from './spotify-http-client.js';
import {
  SpotifyMe,
  SpotifyMeSchema,
  SpotifyPlaylistDetailsSchema,
  SpotifyPlaylistItemsPageSchema,
  SpotifySearchResponseRawSchema,
  SpotifySnapshotResponseSchema,
  SpotifyTrackObject,
  SpotifyTrackObjectSchema,
  SpotifyUserPlaylistsPageSchema
} from './spotify-schemas.js';

export interface PlaylistMetadata {
  description?: string;
  followers: number;
  id: string;
  imageUrl?: string;
  name: string;
  owner: string;
  ownerId?: string;
  totalTracks: number;
  uri: string;
}

export class SpotifyClient {
  constructor(private readonly http: SpotifyHttpClient) {}

  public async addPlaylistItems(
    playlistUriOrId: string,
    uris: string[],
    position?: number
  ): Promise<string> {
    if (uris.length === 0) return '';
    const playlistId = extractSpotifyId(playlistUriOrId);
    let lastSnapshot = '';

    for (let i = 0; i < uris.length; i += 100) {
      const batch = uris.slice(i, i + 100);
      const res = await this.http.request(`/playlists/${playlistId}/items`, {
        body: {
          uris: batch,
          ...(position !== undefined ? { position: position + i } : {})
        },
        method: 'POST',
        schema: SpotifySnapshotResponseSchema
      });
      lastSnapshot = res.snapshot_id;
    }

    return lastSnapshot;
  }

  public async getMe(): Promise<SpotifyMe> {
    return this.http.request('/me', { schema: SpotifyMeSchema });
  }

  public async getPlaylistDetails(playlistUriOrId: string): Promise<PlaylistMetadata> {
    const playlistId = extractSpotifyId(playlistUriOrId);
    const raw = await this.http.request(`/playlists/${playlistId}`, {
      schema: SpotifyPlaylistDetailsSchema
    });

    return {
      ...(raw.description ? { description: raw.description } : {}),
      followers: raw.followers?.total ?? 0,
      id: raw.id,
      ...(raw.images?.[0]?.url ? { imageUrl: raw.images[0].url } : {}),
      name: raw.name,
      owner: raw.owner?.display_name ?? raw.owner?.id ?? 'Unknown',
      ...(raw.owner?.id ? { ownerId: raw.owner.id } : {}),
      totalTracks: raw.items?.total ?? raw.tracks?.total ?? 0,
      uri: raw.uri
    };
  }

  public async getPlaylistItems(playlistUriOrId: string): Promise<TrackItem[]> {
    const playlistId = extractSpotifyId(playlistUriOrId);
    const items: TrackItem[] = [];
    let offset = 0;
    let total = 1;

    while (offset < total) {
      const page = await this.http.request(
        `/playlists/${playlistId}/items?limit=50&offset=${offset}`,
        { schema: SpotifyPlaylistItemsPageSchema }
      );

      if (page.items.length === 0) {
        break;
      }

      // CRITICAL: Advance offset by raw page.items.length BEFORE filtering null/deleted entries.
      offset += page.items.length;
      total = page.total;

      for (const row of page.items) {
        if (!row) continue;
        const media = row.item ?? row.track;
        if (!media) continue;

        items.push(mapTrackObjectToTrackItem(media, row.added_at, row.is_local));
      }
    }

    return items;
  }

  public async getTrack(trackUriOrId: string): Promise<null | SearchResult> {
    const trackId = extractSpotifyId(trackUriOrId);
    try {
      const track = await this.http.request(`/tracks/${trackId}`, {
        schema: SpotifyTrackObjectSchema
      });
      return {
        artist: track.artists.map((a) => a.name).join(', ') || 'Unknown',
        durationMs: track.duration_ms,
        explicit: track.explicit,
        ...(track.album?.images?.[0]?.url ? { imageUrl: track.album.images[0].url } : {}),
        name: track.name,
        popularity: track.popularity,
        type: 'track',
        uri: track.uri
      };
    } catch (error) {
      if (error instanceof SpotifyApiError && error.isNotFound) {
        return null;
      }
      throw error;
    }
  }

  public async getUserPlaylists(maxPlaylists = 500): Promise<SearchResult[]> {
    const playlists: SearchResult[] = [];
    let offset = 0;
    let total = 1;

    while (offset < total && playlists.length < maxPlaylists) {
      const page = await this.http.request(`/me/playlists?limit=50&offset=${offset}`, {
        schema: SpotifyUserPlaylistsPageSchema
      });

      if (page.items.length === 0) {
        break;
      }

      offset += page.items.length;
      total = Math.min(page.total, maxPlaylists);

      for (const p of page.items) {
        if (!p) continue;
        const ownerName = p.owner?.display_name ?? p.owner?.id ?? undefined;
        playlists.push({
          ...(p.description ? { description: p.description } : {}),
          ...(p.images?.[0]?.url ? { imageUrl: p.images[0].url } : {}),
          name: p.name,
          ...(ownerName ? { owner: ownerName } : {}),
          ...(p.owner?.id ? { ownerId: p.owner.id } : {}),
          type: 'playlist',
          uri: p.uri
        });
      }
    }

    return playlists.slice(0, maxPlaylists);
  }

  public async removePlaylistItems(
    playlistUriOrId: string,
    uris: string[],
    snapshotId?: string
  ): Promise<string> {
    if (uris.length === 0) return '';
    const playlistId = extractSpotifyId(playlistUriOrId);
    let lastSnapshot = snapshotId ?? '';

    for (let i = 0; i < uris.length; i += 100) {
      const batch = uris.slice(i, i + 100);
      const res = await this.http.request(`/playlists/${playlistId}/items`, {
        body: {
          items: batch.map((uri) => ({ uri })),
          ...(lastSnapshot ? { snapshot_id: lastSnapshot } : {})
        },
        method: 'DELETE',
        schema: SpotifySnapshotResponseSchema
      });
      lastSnapshot = res.snapshot_id;
    }

    return lastSnapshot;
  }

  public async reorderPlaylistItems(
    playlistUriOrId: string,
    rangeStart: number,
    insertBefore: number,
    rangeLength = 1,
    snapshotId?: string
  ): Promise<string> {
    const playlistId = extractSpotifyId(playlistUriOrId);
    const res = await this.http.request(`/playlists/${playlistId}/items`, {
      body: {
        insert_before: insertBefore,
        range_length: rangeLength,
        range_start: rangeStart,
        ...(snapshotId ? { snapshot_id: snapshotId } : {})
      },
      method: 'PUT',
      schema: SpotifySnapshotResponseSchema
    });
    return res.snapshot_id;
  }

  public async replacePlaylistItems(playlistUriOrId: string, uris: string[]): Promise<string> {
    const playlistId = extractSpotifyId(playlistUriOrId);
    const firstBatch = uris.slice(0, 100);

    const res = await this.http.request(`/playlists/${playlistId}/items`, {
      body: { uris: firstBatch },
      method: 'PUT',
      schema: SpotifySnapshotResponseSchema
    });

    if (uris.length > 100) {
      return this.addPlaylistItems(playlistId, uris.slice(100));
    }

    return res.snapshot_id;
  }

  public async search(
    query: string,
    type: SearchType,
    limit: number = SPOTIFY_SEARCH_MAX_LIMIT
  ): Promise<SearchResult[]> {
    const clampedLimit = Math.max(1, Math.min(limit, SPOTIFY_SEARCH_MAX_LIMIT));
    const params = new URLSearchParams({
      limit: String(clampedLimit),
      q: query,
      type
    });

    const raw = await this.http.request(`/search?${params.toString()}`, {
      schema: SpotifySearchResponseRawSchema
    });

    const results: SearchResult[] = [];

    if (raw.tracks) {
      for (const track of raw.tracks.items) {
        if (!track) continue;
        results.push({
          artist: track.artists.map((a) => a.name).join(', ') || 'Unknown',
          durationMs: track.duration_ms,
          explicit: track.explicit,
          ...(track.album?.images?.[0]?.url ? { imageUrl: track.album.images[0].url } : {}),
          name: track.name,
          popularity: track.popularity,
          type: 'track',
          uri: track.uri
        });
      }
    }

    if (raw.artists) {
      for (const artist of raw.artists.items) {
        if (!artist) continue;
        results.push({
          ...(artist.images[0]?.url ? { imageUrl: artist.images[0].url } : {}),
          name: artist.name,
          popularity: artist.popularity,
          type: 'artist',
          uri: artist.uri
        });
      }
    }

    if (raw.playlists) {
      for (const playlist of raw.playlists.items) {
        if (!playlist) continue;
        const ownerName = playlist.owner?.display_name ?? playlist.owner?.id ?? undefined;
        results.push({
          ...(playlist.description ? { description: playlist.description } : {}),
          ...(playlist.images?.[0]?.url ? { imageUrl: playlist.images[0].url } : {}),
          name: playlist.name,
          ...(ownerName ? { owner: ownerName } : {}),
          ...(playlist.owner?.id ? { ownerId: playlist.owner.id } : {}),
          type: 'playlist',
          uri: playlist.uri
        });
      }
    }

    return results;
  }
}

function mapTrackObjectToTrackItem(
  media: SpotifyTrackObject,
  addedAtRaw?: null | string,
  rowIsLocal?: boolean
): TrackItem {
  const artistNames = media.artists.map((a) => a.name).filter(Boolean);
  const parsedDate = addedAtRaw ? new Date(addedAtRaw) : new Date();
  const addedAt = Number.isNaN(parsedDate.getTime())
    ? new Date().toISOString()
    : parsedDate.toISOString();

  return {
    addedAt,
    album: media.album?.name ?? '',
    artist: artistNames[0] ?? 'Unknown',
    artists: artistNames,
    durationMs: media.duration_ms ?? 0,
    explicit: media.explicit ?? false,
    imageUrl: media.album?.images?.[0]?.url,
    isEpisode: media.type === 'episode',
    isLocal: Boolean(rowIsLocal || media.is_local),
    name: media.name,
    popularity: media.popularity ?? 0,
    uri: media.uri
  };
}
