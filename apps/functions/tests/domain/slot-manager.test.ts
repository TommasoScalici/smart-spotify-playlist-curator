import { MandatoryTrack } from '@smart-spotify-curator/shared';
import { describe, expect, it } from 'vitest';

import { arrangePlaylist } from '../../src/domain/slot-manager.js';
import { AiCandidateTrack, DomainTrack } from '../../src/domain/types.js';

function makeAiTrack(idx: number, artist = `AI Artist ${idx}`): AiCandidateTrack {
  const uri = `spotify:track:aiai${String(idx).padStart(18, '0')}`;
  return {
    addedAt: new Date(),
    artist,
    name: `AI Song ${idx}`,
    normalizedUri: uri,
    popularity: 70,
    primaryArtistKey: artist.toLowerCase(),
    reasoning: 'Matches progressive instrumental vibe.',
    uri
  };
}

function makeDomainTrack(idx: number, artist = `Artist ${idx}`, ageDays = idx): DomainTrack {
  const uri = `spotify:track:surv${String(idx).padStart(18, '0')}`;
  return {
    album: 'Album',
    artist,
    effectiveAddedAt: new Date(Date.now() - ageDays * 86_400_000),
    isVip: false,
    name: `Song ${idx}`,
    normalizedUri: uri,
    popularity: 50 + (idx % 40),
    primaryArtistKey: artist.toLowerCase(),
    uri
  };
}

describe('arrangePlaylist', () => {
  it('locks VIP tracks in exact slots and surfaces new AI tracks first while preserving survivor order in smart_diff', () => {
    const vip1: MandatoryTrack = {
      positionRange: { max: 1, min: 1 },
      uri: 'spotify:track:vip1000000000000000001'
    };
    const vip2: MandatoryTrack = {
      positionRange: { max: 4, min: 4 },
      uri: 'spotify:track:vip2000000000000000002'
    };

    const survivors = [makeDomainTrack(1), makeDomainTrack(2), makeDomainTrack(3)];
    const aiTracks = [makeAiTrack(1)];

    const result = arrangePlaylist({
      aiTracks,
      mandatoryTracks: [vip1, vip2],
      reorderMode: 'smart_diff',
      sizeLimitStrategy: 'drop_oldest',
      survivingTracks: survivors,
      targetTotalTracks: 6
    });

    expect(result).toHaveLength(6);
    expect(result[0]).toBe(vip1.uri);
    expect(result[1]).toBe(aiTracks[0]!.uri);
    expect(result[2]).toBe(survivors[0]!.uri);
    expect(result[3]).toBe(vip2.uri);
    expect(result[4]).toBe(survivors[1]!.uri);
    expect(result[5]).toBe(survivors[2]!.uri);
  });

  it('truncates oldest survivors first when using drop_oldest strategy', () => {
    const oldTrack = makeDomainTrack(1, 'A', 100);
    const newerTrack = makeDomainTrack(2, 'B', 10);
    const newestTrack = makeDomainTrack(3, 'C', 1);
    const ai = makeAiTrack(1);

    const result = arrangePlaylist({
      aiTracks: [ai],
      mandatoryTracks: [],
      reorderMode: 'smart_diff',
      sizeLimitStrategy: 'drop_oldest',
      survivingTracks: [oldTrack, newerTrack, newestTrack],
      targetTotalTracks: 3
    });

    expect(result).toHaveLength(3);
    expect(result).toContain(ai.uri);
    expect(result).toContain(newerTrack.uri);
    expect(result).toContain(newestTrack.uri);
    expect(result).not.toContain(oldTrack.uri);
  });

  it('prevents same-artist adjacency in full_shuffle while never moving VIP-locked slots', () => {
    const vip: MandatoryTrack = {
      positionRange: { max: 1, min: 1 },
      uri: 'spotify:track:vip1000000000000000001'
    };

    const survivors = [
      makeDomainTrack(1, 'Plini'),
      makeDomainTrack(2, 'Plini'),
      makeDomainTrack(3, 'Intervals'),
      makeDomainTrack(4, 'Polyphia'),
      makeDomainTrack(5, 'Chon')
    ];

    const result = arrangePlaylist({
      aiTracks: [],
      mandatoryTracks: [vip],
      reorderMode: 'full_shuffle',
      rng: () => 0.25,
      sizeLimitStrategy: 'drop_random',
      survivingTracks: survivors,
      targetTotalTracks: 6
    });

    expect(result[0]).toBe(vip.uri);
    const artistByUri = new Map(survivors.map((s) => [s.uri, s.primaryArtistKey]));
    for (let i = 1; i < result.length; i++) {
      const prev = artistByUri.get(result[i - 1]!);
      const curr = artistByUri.get(result[i]!);
      if (prev && curr) {
        expect(prev).not.toBe(curr);
      }
    }
  });

  it('disperses 3 same-artist VIP tracks across a shared 1..10 range instead of clustering at 1,2,3', () => {
    const vip1: MandatoryTrack = {
      artist: 'Lofi Coder',
      positionRange: { max: 10, min: 1 },
      uri: 'spotify:track:vip1000000000000000001'
    };
    const vip2: MandatoryTrack = {
      artist: 'Lofi Coder',
      positionRange: { max: 10, min: 1 },
      uri: 'spotify:track:vip2000000000000000002'
    };
    const vip3: MandatoryTrack = {
      artist: 'Lofi Coder',
      positionRange: { max: 10, min: 1 },
      uri: 'spotify:track:vip3000000000000000003'
    };

    const survivors = Array.from({ length: 7 }, (_, idx) =>
      makeDomainTrack(idx + 1, `Other Artist ${idx + 1}`)
    );

    const result = arrangePlaylist({
      aiTracks: [],
      mandatoryTracks: [vip1, vip2, vip3],
      reorderMode: 'smart_diff',
      sizeLimitStrategy: 'drop_oldest',
      survivingTracks: survivors,
      targetTotalTracks: 10
    });

    const idx1 = result.indexOf(vip1.uri);
    const idx2 = result.indexOf(vip2.uri);
    const idx3 = result.indexOf(vip3.uri);
    const sorted = [idx1, idx2, idx3].sort((a, b) => a - b);

    expect(sorted[0]).toBeGreaterThanOrEqual(0);
    expect(sorted[2]).toBeLessThanOrEqual(9);
    // Must not be adjacent (e.g. 0, 1, 2)
    expect(sorted[1]! - sorted[0]!).toBeGreaterThan(1);
    expect(sorted[2]! - sorted[1]!).toBeGreaterThan(1);
  });

  it('preserves well-placed VIP position in smart_diff and enforces global anti-adjacency around VIPs', () => {
    const vip: MandatoryTrack = {
      artist: 'Plini',
      positionRange: { max: 5, min: 1 },
      uri: 'spotify:track:vip1000000000000000001'
    };

    const survivors = [
      makeDomainTrack(1, 'Intervals'),
      makeDomainTrack(2, 'Polyphia'),
      makeDomainTrack(3, 'Chon')
    ];
    const aiTracks = [makeAiTrack(1, 'Plini')];

    const result = arrangePlaylist({
      aiTracks,
      currentUris: [survivors[0]!.uri, survivors[1]!.uri, vip.uri, survivors[2]!.uri],
      mandatoryTracks: [vip],
      reorderMode: 'smart_diff',
      sizeLimitStrategy: 'drop_oldest',
      survivingTracks: survivors,
      targetTotalTracks: 5
    });

    // VIP stayed at its original index 2 inside [0..4]
    expect(result[2]).toBe(vip.uri);
    // AI track ('Plini') must NOT sit adjacent to VIP ('Plini') at index 1 or 3
    const aiIdx = result.indexOf(aiTracks[0]!.uri);
    expect(Math.abs(aiIdx - 2)).toBeGreaterThan(1);
  });
});
