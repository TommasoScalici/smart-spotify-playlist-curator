import { PlaylistConfigSchema, SearchResult } from '@smart-spotify-curator/shared';
import { describe, expect, it, vi } from 'vitest';

import { scoreSpotifyCandidate, SmartTrackMatcher } from '../../src/ai/smart-track-matcher.js';

describe('SmartTrackMatcher', () => {
  it('scores candidates and hard-rejects explicit, short, and live/remix versions', () => {
    const base: SearchResult = {
      artist: 'Animals As Leaders',
      durationMs: 240_000,
      explicit: false,
      name: 'CAFO',
      type: 'track',
      uri: 'spotify:track:1111111111111111111111'
    };

    expect(
      scoreSpotifyCandidate({ artist: 'Animals As Leaders', track: 'CAFO' }, base, {
        allowExplicit: true
      })
    ).toBe(1);

    expect(
      scoreSpotifyCandidate(
        { artist: 'Animals As Leaders', track: 'CAFO' },
        { ...base, explicit: true },
        { allowExplicit: false }
      )
    ).toBe(-1);

    expect(
      scoreSpotifyCandidate(
        { artist: 'Animals As Leaders', track: 'CAFO' },
        { ...base, durationMs: 45_000 },
        { allowExplicit: true }
      )
    ).toBe(-1);

    expect(
      scoreSpotifyCandidate(
        { artist: 'Animals As Leaders', track: 'CAFO' },
        { ...base, name: 'CAFO - Live in Tokyo' },
        { allowExplicit: true }
      )
    ).toBe(-1);
  });

  it('skips blacklisted URIs, invokes GeminiDecisionVerifier for instrumental playlists, and preserves reasoning', async () => {
    const config = PlaylistConfigSchema.parse({
      aiGeneration: {
        enableDecisionVerification: true,
        isInstrumentalOnly: true,
        tracksToAdd: 2
      },
      curationRules: { allowExplicit: false, maxTracksPerArtist: 1 },
      id: 'spotify:playlist:37i9dQZF1DXcBWIGoYBM5M',
      name: 'Instrumental Prog'
    });

    const blacklistedUri = 'spotify:track:banned1111111111111111';
    const validUri = 'spotify:track:valid22222222222222222';

    const searchMock = vi.fn().mockImplementation(async (query: string) => {
      if (query.includes('Banned')) {
        return [
          {
            artist: 'Banned Artist',
            durationMs: 220_000,
            explicit: false,
            name: 'Banned Song',
            type: 'track',
            uri: blacklistedUri
          }
        ];
      }
      return [
        {
          artist: 'Plini',
          durationMs: 250_000,
          explicit: false,
          name: 'Selenium Forest',
          popularity: 58,
          type: 'track',
          uri: validUri
        }
      ];
    });

    const verifyMock = vi.fn().mockResolvedValue({
      accepted: true,
      confidence: 0.93,
      fitsVibeScore: 0.93,
      isInstrumentalScore: 0.98
    });

    const matcher = new SmartTrackMatcher(
      { search: searchMock },
      { verifyTrackCandidate: verifyMock }
    );

    const results = await matcher.matchSuggestions({
      blacklistedUris: new Set([blacklistedUri]),
      config,
      existingUris: new Set(),
      initialArtistCounts: new Map(),
      neededCount: 2,
      playlistBrief: 'Instrumental prog',
      suggestions: [
        { artist: 'Banned Artist', reasoning: 'Should be skipped', track: 'Banned Song' },
        {
          artist: 'Plini',
          reasoning: 'Pure instrumental prog masterpiece.',
          track: 'Selenium Forest'
        }
      ]
    });

    expect(searchMock).toHaveBeenCalledWith(expect.any(String), 'track', 5);
    expect(verifyMock).toHaveBeenCalledTimes(1);
    expect(results).toHaveLength(1);
    expect(results[0]?.uri).toBe(validUri);
    expect(results[0]?.reasoning).toBe('Pure instrumental prog masterpiece.');
    expect(results[0]?.decisionConfidence).toBe(0.93);
  });
});
