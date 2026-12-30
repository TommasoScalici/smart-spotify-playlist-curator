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
});
