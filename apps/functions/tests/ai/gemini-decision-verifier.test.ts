import { SearchResult } from '@smart-spotify-curator/shared';
import { describe, expect, it, vi } from 'vitest';

import { GeminiDecisionVerifier } from '../../src/ai/gemini-decision-verifier.js';

const CANDIDATE: SearchResult = {
  artist: 'Plini',
  durationMs: 260_000,
  explicit: false,
  name: 'Electric Sunrise',
  popularity: 60,
  type: 'track',
  uri: 'spotify:track:1111111111111111111111'
};

describe('GeminiDecisionVerifier', () => {
  it('accepts instrumental track when both fits_vibe and is_instrumental pass thresholds', async () => {
    const createMock = vi.fn().mockResolvedValue({
      answers: {
        fits_vibe: { noul: 0.9 },
        is_instrumental: { noul: 0.95 }
      }
    });

    const verifier = new GeminiDecisionVerifier({ create: createMock });
    const result = await verifier.verifyTrackCandidate({
      allowExplicit: true,
      candidate: CANDIDATE,
      isInstrumentalOnly: true,
      playlistBrief: 'Instrumental prog metal',
      playlistName: 'Instrumental Prog'
    });

    expect(result.accepted).toBe(true);
    expect(result.confidence).toBe(0.9);
  });

  it('rejects vocal track when is_instrumental score is below threshold', async () => {
    const createMock = vi.fn().mockResolvedValue({
      answers: {
        fits_vibe: { noul: 0.85 },
        is_instrumental: { noul: 0.2 }
      }
    });

    const verifier = new GeminiDecisionVerifier({ create: createMock });
    const result = await verifier.verifyTrackCandidate({
      allowExplicit: true,
      candidate: CANDIDATE,
      isInstrumentalOnly: true,
      playlistBrief: 'Instrumental prog metal',
      playlistName: 'Instrumental Prog'
    });

    expect(result.accepted).toBe(false);
  });

  it('falls back gracefully if Decisions API errors', async () => {
    const createMock = vi.fn().mockRejectedValue(new Error('Network timeout'));
    const verifier = new GeminiDecisionVerifier({ create: createMock });

    const result = await verifier.verifyTrackCandidate({
      allowExplicit: true,
      candidate: CANDIDATE,
      isInstrumentalOnly: false,
      playlistBrief: 'Rock',
      playlistName: 'Heavy Riffs'
    });

    expect(result.accepted).toBe(true);
    expect(result.confidence).toBe(0.5);
  });
});
