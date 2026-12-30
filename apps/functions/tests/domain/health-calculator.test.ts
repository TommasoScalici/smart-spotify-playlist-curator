import { PlaylistConfigSchema, TrackItem } from '@smart-spotify-curator/shared';
import { describe, expect, it } from 'vitest';

import { calculatePlaylistHealth } from '../../src/domain/health-calculator.js';

describe('calculatePlaylistHealth', () => {
  it('computes expiring soon, duplicates, average age, top artists, and VIP coverage', () => {
    const now = new Date('2026-12-30T00:00:00.000Z');
    const vipUri = 'spotify:track:vip1000000000000000001';

    const config = PlaylistConfigSchema.parse({
      curationRules: { maxTrackAgeDays: 30 },
      id: 'spotify:playlist:37i9dQZF1DXcBWIGoYBM5M',
      mandatoryTracks: [{ positionRange: { max: 1, min: 1 }, uri: vipUri }],
      name: 'Instrumental Prog',
      settings: { targetTotalTracks: 50 }
    });

    const tracks: TrackItem[] = [
      {
        addedAt: '2026-12-20T00:00:00.000Z', // 10 days old
        album: 'A',
        artist: 'Plini',
        artists: ['Plini'],
        durationMs: 200_000,
        explicit: false,
        isEpisode: false,
        isLocal: false,
        name: 'VIP Song',
        popularity: 60,
        uri: vipUri
      },
      {
        addedAt: '2026-12-03T00:00:00.000Z', // 27 days old -> expiring soon (window 23..30)
        album: 'B',
        artist: 'Plini',
        artists: ['Plini'],
        durationMs: 200_000,
        explicit: false,
        isEpisode: false,
        isLocal: false,
        name: 'Expiring Song',
        popularity: 55,
        uri: 'spotify:track:expiring10000000000001'
      },
      {
        addedAt: '2026-12-03T00:00:00.000Z', // duplicate of above
        album: 'B',
        artist: 'Plini',
        artists: ['Plini'],
        durationMs: 200_000,
        explicit: false,
        isEpisode: false,
        isLocal: false,
        name: 'Expiring Song',
        popularity: 55,
        uri: 'spotify:track:expiring10000000000001'
      }
    ];

    const health = calculatePlaylistHealth({
      config,
      metadata: {
        description: 'Prog metal',
        followers: 2309,
        id: '37i9dQZF1DXcBWIGoYBM5M',
        name: 'Instrumental Prog',
        owner: 'Tommaso',
        totalTracks: 3,
        uri: config.id
      },
      now,
      tracks
    });

    expect(health.followers).toBe(2309);
    expect(health.totalTracks).toBe(3);
    expect(health.duplicateCount).toBe(1);
    expect(health.expiringSoonCount).toBe(1);
    expect(health.vipPresentCount).toBe(1);
    expect(health.vipTotalCount).toBe(1);
    expect(health.uniqueArtistsCount).toBe(1);
    expect(health.topArtists[0]).toEqual({ artist: 'Plini', count: 3 });
    expect(health.averageTrackAgeDays).toBeGreaterThan(20);
  });
});
