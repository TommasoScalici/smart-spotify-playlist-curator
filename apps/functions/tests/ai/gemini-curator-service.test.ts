import { DEFAULT_AI_MODEL, PlaylistConfigSchema } from '@smart-spotify-curator/shared';
import { describe, expect, it, vi } from 'vitest';

import { GeminiCuratorService } from '../../src/ai/gemini-curator-service.js';

describe('GeminiCuratorService', () => {
  it('parses structured track suggestions and falls back from gemini-4-neon to gemini-helium on error', async () => {
    const createMock = vi
      .fn()
      .mockRejectedValueOnce(new Error('Model overloaded'))
      .mockResolvedValueOnce({
        output_text: JSON.stringify({
          suggestions: [
            {
              artist: 'Plini',
              reasoning: 'Instrumental progressive guitar work matching the playlist vibe.',
              track: 'Electric Sunrise'
            }
          ]
        })
      });

    const service = new GeminiCuratorService({ create: createMock });
    const config = PlaylistConfigSchema.parse({
      aiGeneration: { model: 'gemini-4-neon', tracksToAdd: 1 },
      id: 'spotify:playlist:37i9dQZF1DXcBWIGoYBM5M',
      name: 'Instrumental Prog'
    });

    const results = await service.generateTrackSuggestions({
      config,
      count: 1,
      excludedSignatures: ['Intervals - Lock & Key']
    });

    expect(createMock).toHaveBeenCalledTimes(2);
    expect(createMock.mock.calls[0]?.[0]?.model).toBe('gemini-4-neon');
    expect(createMock.mock.calls[1]?.[0]?.model).toBe(DEFAULT_AI_MODEL);
    expect(results).toHaveLength(1);
    expect(results[0]?.track).toBe('Electric Sunrise');
  });

  it('suggests deduplicated reference artists up to requested count', async () => {
    const createMock = vi.fn().mockResolvedValue({
      output_text: JSON.stringify({
        artists: ['Plini', 'Plini', 'Animals As Leaders', 'Polyphia']
      })
    });

    const service = new GeminiCuratorService({ create: createMock });
    const artists = await service.suggestReferenceArtists({
      count: 2,
      excludedArtists: ['Nujabes'],
      model: 'gemini-helium',
      playlistArtists: ['Jinsang', 'Kupla'],
      playlistName: 'Lofi Coding'
    });

    expect(artists).toEqual(['Plini', 'Animals As Leaders']);
    const callInput = String(createMock.mock.calls[0]?.[0]?.input ?? '');
    expect(callInput).toContain('Nujabes');
    expect(callInput).toContain('Jinsang');
    expect(callInput).toContain('Kupla');
  });
});
