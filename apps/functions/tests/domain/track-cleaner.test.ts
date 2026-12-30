import { PlaylistConfig, PlaylistConfigSchema, TrackItem } from '@smart-spotify-curator/shared';
import { describe, expect, it } from 'vitest';

import { cleanTracks } from '../../src/domain/track-cleaner.js';

const BASE_NOW = new Date('2026-12-30T12:00:00.000Z');

function makeConfig(overrides: Partial<PlaylistConfig> = {}): PlaylistConfig {
  return PlaylistConfigSchema.parse({
    aiGeneration: { enabled: true, tracksToAdd: 5 },
    curationRules: {
      allowExplicit: true,
      maxTrackAgeDays: 30,
      maxTracksPerArtist: 2,
      removeDuplicates: true,
      reorderMode: 'smart_diff',
      sizeLimitStrategy: 'drop_oldest'
    },
    id: 'spotify:playlist:37i9dQZF1DXcBWIGoYBM5M',
    mandatoryTracks: [],
    name: 'Test Playlist',
    settings: { targetTotalTracks: 50 },
    ...overrides
  });
}

function makeTrack(overrides: Partial<TrackItem> = {}): TrackItem {
  return {
    addedAt: '2026-12-20T12:00:00.000Z',
    album: 'Album',
    artist: 'Plini',
    artists: ['Plini'],
    durationMs: 240_000,
    explicit: false,
    isEpisode: false,
    isLocal: false,
    name: 'Electric Sunrise',
    popularity: 60,
    uri: 'spotify:track:1111111111111111111111',
    ...overrides
  };
}

describe('cleanTracks', () => {
  it('removes local files and podcast episodes as unsupported_format', () => {
    const config = makeConfig();
    const result = cleanTracks({
      config,
      currentTracks: [
        makeTrack({ isLocal: true, name: 'Local MP3', uri: 'spotify:local:a:b:c:1' }),
        makeTrack({ isEpisode: true, name: 'Podcast Ep', uri: 'spotify:episode:ep1' }),
        makeTrack({ uri: 'spotify:track:valid11111111111111111' })
      ],
      now: BASE_NOW
    });

    expect(result.hasLocalTracks).toBe(true);
    expect(result.hasEpisodes).toBe(true);
    expect(result.surviving).toHaveLength(1);
    expect(result.removed.map((r) => r.reason)).toEqual([
      'unsupported_format',
      'unsupported_format'
    ]);
  });

  it('deduplicates identical URIs and remastered/single editions of the same song', () => {
    const config = makeConfig();
    const result = cleanTracks({
      config,
      currentTracks: [
        makeTrack({ name: 'CAFO', uri: 'spotify:track:aaaaaaaaaaaaaaaaaaaaaa' }),
        makeTrack({ name: 'CAFO - Remastered 2022', uri: 'spotify:track:bbbbbbbbbbbbbbbbbbbbbb' }),
        makeTrack({ name: 'CAFO (Radio Edit)', uri: 'spotify:track:cccccccccccccccccccccc' })
      ],
      now: BASE_NOW
    });

    expect(result.surviving).toHaveLength(1);
    expect(result.removed).toHaveLength(2);
    expect(result.removed.every((r) => r.reason === 'duplicate')).toBe(true);
  });

  it('expires old tracks while protecting VIPs and using trackAges in full_shuffle mode', () => {
    const vipUri = 'spotify:track:vip1111111111111111111';
    const shuffledOldUri = 'spotify:track:old1111111111111111111';
    const config = makeConfig({
      curationRules: {
        allowExplicit: true,
        maxTrackAgeDays: 30,
        maxTracksPerArtist: 2,
        removeDuplicates: true,
        reorderMode: 'full_shuffle',
        sizeLimitStrategy: 'drop_oldest'
      },
      mandatoryTracks: [{ positionRange: { max: 1, min: 1 }, uri: vipUri }]
    });

    const result = cleanTracks({
      config,
      currentTracks: [
        makeTrack({ addedAt: '2025-01-01T00:00:00.000Z', name: 'VIP', uri: vipUri }),
        makeTrack({
          addedAt: '2026-12-29T00:00:00.000Z',
          artist: 'Intervals',
          name: 'Shuffled Old',
          uri: shuffledOldUri
        })
      ],
      now: BASE_NOW,
      trackAges: {
        [shuffledOldUri]: '2026-10-01T00:00:00.000Z'
      }
    });

    expect(result.surviving.map((t) => t.uri)).toEqual([vipUri]);
    expect(result.removed).toHaveLength(1);
    expect(result.removed[0]?.reason).toBe('expired');
  });

  it('enforces maxTracksPerArtist case-insensitively while bypassing Various Artists', () => {
    const config = makeConfig({
      curationRules: {
        allowExplicit: true,
        maxTrackAgeDays: 90,
        maxTracksPerArtist: 1,
        removeDuplicates: true,
        reorderMode: 'smart_diff',
        sizeLimitStrategy: 'drop_oldest'
      }
    });

    const result = cleanTracks({
      config,
      currentTracks: [
        makeTrack({
          artist: 'Plini',
          name: 'Track 1',
          uri: 'spotify:track:1111111111111111111111'
        }),
        makeTrack({
          artist: 'plini',
          name: 'Track 2',
          uri: 'spotify:track:2222222222222222222222'
        }),
        makeTrack({
          artist: 'Various Artists',
          name: 'VA 1',
          uri: 'spotify:track:3333333333333333333333'
        }),
        makeTrack({
          artist: 'Various Artists',
          name: 'VA 2',
          uri: 'spotify:track:4444444444444444444444'
        })
      ],
      now: BASE_NOW
    });

    expect(result.surviving).toHaveLength(3);
    expect(result.removed).toHaveLength(1);
    expect(result.removed[0]?.reason).toBe('artist_limit');
  });
});
