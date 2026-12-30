import { GoogleGenAI } from '@google/genai';
import { DECISION_AI_MODEL, SearchResult } from '@smart-spotify-curator/shared';
import * as logger from 'firebase-functions/logger';

import { getEnv } from '../infra/env.js';

export interface DecisionAnswer {
  confidence?: number;
  noul?: number;
  type?: string;
}

export interface DecisionsClientLike {
  create: (body: Record<string, unknown>) => Promise<{
    answers?: Record<string, DecisionAnswer>;
  }>;
}

export interface DecisionVerificationResult {
  accepted: boolean;
  confidence: number;
  fitsVibeScore: number;
  isInstrumentalScore?: number;
}

const FITS_VIBE_THRESHOLD = 0.55;
const INSTRUMENTAL_THRESHOLD = 0.65;

export class GeminiDecisionVerifier {
  private readonly decisionsApi: DecisionsClientLike;

  constructor(decisionsApi?: DecisionsClientLike) {
    if (decisionsApi) {
      this.decisionsApi = decisionsApi;
      return;
    }

    const { GOOGLE_AI_API_KEY } = getEnv();
    if (!GOOGLE_AI_API_KEY) {
      throw new Error('GOOGLE_AI_API_KEY is not configured.');
    }

    const client = new GoogleGenAI({
      apiKey: GOOGLE_AI_API_KEY,
      httpOptions: { apiVersion: 'v1beta' }
    });
    this.decisionsApi = client.decisions as unknown as DecisionsClientLike;
  }

  public async verifyTrackCandidate(params: {
    allowExplicit: boolean;
    candidate: SearchResult;
    isInstrumentalOnly: boolean;
    playlistBrief: string;
    playlistName: string;
  }): Promise<DecisionVerificationResult> {
    const { allowExplicit, candidate, isInstrumentalOnly, playlistBrief, playlistName } = params;

    const input = [
      `Target Playlist: "${playlistName}"`,
      `Playlist Brief:\n${playlistBrief}`,
      `Candidate Track: "${candidate.name}" by "${candidate.artist ?? 'Unknown'}"`,
      `Explicit: ${candidate.explicit ? 'yes' : 'no'}, DurationMs: ${candidate.durationMs ?? 'unknown'}, Popularity: ${candidate.popularity ?? 'unknown'}`
    ].join('\n\n');

    const questions: Record<string, { instructions: string; type: 'noul' }> = {
      fits_vibe: {
        instructions: `Does this track authentically fit the genre, mood, and explicitness policy (allowExplicit=${allowExplicit}) of the target playlist?`,
        type: 'noul'
      }
    };

    if (isInstrumentalOnly) {
      questions.is_instrumental = {
        instructions:
          'Is this track 100% instrumental (no singing, rap, or lead vocals)? Answer no if it normally has vocals.',
        type: 'noul'
      };
    }

    try {
      const response = await this.decisionsApi.create({
        input,
        model: DECISION_AI_MODEL,
        questions
      });

      const fitsVibeScore = response.answers?.fits_vibe?.noul ?? 0.5;
      const isInstrumentalScore = isInstrumentalOnly
        ? (response.answers?.is_instrumental?.noul ?? 0.5)
        : undefined;

      const accepted =
        fitsVibeScore >= FITS_VIBE_THRESHOLD &&
        (!isInstrumentalOnly || (isInstrumentalScore ?? 0) >= INSTRUMENTAL_THRESHOLD);

      const confidence =
        isInstrumentalScore !== undefined
          ? Math.min(fitsVibeScore, isInstrumentalScore)
          : fitsVibeScore;

      return {
        accepted,
        confidence: Math.round(confidence * 100) / 100,
        fitsVibeScore,
        isInstrumentalScore
      };
    } catch (error) {
      logger.warn('Gemini Decision 2 verification failed; gracefully accepting candidate.', {
        error: error instanceof Error ? error.message : String(error),
        track: candidate.name
      });
      return {
        accepted: true,
        confidence: 0.5,
        fitsVibeScore: 0.5
      };
    }
  }
}
