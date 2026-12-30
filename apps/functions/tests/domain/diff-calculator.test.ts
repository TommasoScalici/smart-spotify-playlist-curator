import { PlaylistConfigSchema, RemovalReason, TrackItem } from '@smart-spotify-curator/shared';
import { describe, expect, it } from 'vitest';

import { calculateCurationDiff } from '../../src/domain/diff-calculator.js';
import { AiCandidateTrack, DomainTrack } from '../../src/domain/types.js';

describe('calculateCurationDiff', () => {
  it('preserves initial removal reasons even when AI tracks are excluded before apply', () => {
    const config = PlaylistConfigSchema.parse({
      id: 'spotify:playlist:37i9dQZF1DXcBWIGoYBM5M',
      mandatoryTracks: [
        { positionRange: { max: 1, min: 1 }, uri: 'spotify:track:vip1000000000000000001' }
      ],
      name: 'Prog'
    });

    const currentTracks: TrackItem[] = [
      {
        addedAt: '2026-12-01T00:00:00.000Z',
        album: 'A',
        artist: 'Plini',
        artists: ['Plini'],
        durationMs: 200_000,
        explicit: false,
        isEpisode: false,
        isLocal: false,
        name: 'VIP Track',
        popularity: 60,
        uri: 'spotify:track:vip1000000000000000001'
      },
      {
        addedAt: '2025-01-01T00:00:00.000Z',
        album: 'B',
        artist: 'Old Band',
        artists: ['Old Band'],
        durationMs: 200_000,
        explicit: false,
        isEpisode: false,
        isLocal: false,
        name: 'Old Track',
        popularity: 40,
        uri: 'spotify:track:old1000000000000000001'
      }
    ];

    const survivingTracks: DomainTrack[] = [
      {
        album: 'A',
        artist: 'Plini',
        effectiveAddedAt: new Date('2026-12-01T00:00:00.000Z'),
        isVip: true,
        name: 'VIP Track',
        normalizedUri: 'spotify:track:vip1000000000000000001',
        popularity: 60,
        primaryArtistKey: 'plini',
        uri: 'spotify:track:vip1000000000000000001'
      }
    ];

    const aiTracks: AiCandidateTrack[] = [
      {
        addedAt: new Date(),
        artist: 'Intervals',
        decisionConfidence: 0.91,
        name: 'Lock & Key',
        normalizedUri: 'spotify:track:ai10000000000000000001',
        popularity: 55,
        primaryArtistKey: 'intervals',
        reasoning: 'Instrumental prog metal guitar anthem.',
        uri: 'spotify:track:ai10000000000000000001'
      }
    ];

    const initialRemovalReasons = new Map<string, RemovalReason>([
      ['spotify:track:old1000000000000000001', 'expired']
    ]);

    const { breakdown, diff } = calculateCurationDiff({
      aiTracks,
      currentTracks,
      estimatedSpotifyWrites: 2,
      finalTrackUris: [
        'spotify:track:vip1000000000000000001',
        'spotify:track:ai10000000000000000001'
      ],
      initialRemovalReasons,
      mandatoryTracks: config.mandatoryTracks,
      survivingTracks,
      targetTotalTracks: 15
    });

    expect(diff.removed).toHaveLength(1);
    expect(diff.removed[0]?.reason).toBe('expired');
    expect(breakdown.expired).toBe(1);
    expect(diff.added[0]?.reasoning).toBe('Instrumental prog metal guitar anthem.');
    expect(diff.added[0]?.decisionConfidence).toBe(0.91);
    expect(diff.keptMandatory).toHaveLength(1);
  });
});
