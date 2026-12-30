import { describe, expect, it } from 'vitest';

import {
  ActivityRunSchema,
  AuthenticateWithSpotifyRequestSchema,
  BlacklistEntrySchema,
  CurationDiffSchema,
  DEFAULT_AI_MODEL,
  PlaylistConfigSchema,
  SearchResultSchema,
  SearchSpotifyRequestSchema
} from '../src/index.js';

describe('Shared Zod v4 Schemas', () => {
  describe('PlaylistConfigSchema', () => {
    it('applies clean v2 defaults for a valid playlist config', () => {
      const parsed = PlaylistConfigSchema.parse({
        id: 'spotify:playlist:37i9dQZF1DXcBWIGoYBM5M',
        name: 'Instrumental Prog'
      });

      expect(parsed.aiGeneration.model).toBe(DEFAULT_AI_MODEL);
      expect(parsed.aiGeneration.enableDecisionVerification).toBe(true);
      expect(parsed.curationRules.reorderMode).toBe('smart_diff');
      expect(parsed.curationRules.allowExplicit).toBe(true);
      expect(parsed.settings.targetTotalTracks).toBe(50);
      expect(parsed.mandatoryTracks).toEqual([]);
    });

    it('rejects invalid Spotify playlist URI', () => {
      const result = PlaylistConfigSchema.safeParse({
        id: 'spotify:track:123',
        name: 'Invalid'
      });
      expect(result.success).toBe(false);
    });

    it('rejects when targetTotalTracks is less than AI tracks + VIP tracks', () => {
      const result = PlaylistConfigSchema.safeParse({
        aiGeneration: { enabled: true, tracksToAdd: 10 },
        id: 'spotify:playlist:37i9dQZF1DXcBWIGoYBM5M',
        mandatoryTracks: [
          { positionRange: { max: 2, min: 1 }, uri: 'spotify:track:4uLU6hMCjMI75M1A2tKUQC' }
        ],
        name: 'Too Small',
        settings: { targetTotalTracks: 10 }
      });

      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error.issues[0]?.path).toEqual(['settings', 'targetTotalTracks']);
      }
    });

    it('rejects when a VIP track max position exceeds targetTotalTracks', () => {
      const result = PlaylistConfigSchema.safeParse({
        aiGeneration: { enabled: false, tracksToAdd: 0 },
        id: 'spotify:playlist:37i9dQZF1DXcBWIGoYBM5M',
        mandatoryTracks: [
          { positionRange: { max: 25, min: 1 }, uri: 'spotify:track:4uLU6hMCjMI75M1A2tKUQC' }
        ],
        name: 'VIP Out of Bounds',
        settings: { targetTotalTracks: 20 }
      });

      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error.issues[0]?.path).toEqual([
          'mandatoryTracks',
          0,
          'positionRange',
          'max'
        ]);
      }
    });

    it('rejects when a VIP track min position > max position', () => {
      const result = PlaylistConfigSchema.safeParse({
        id: 'spotify:playlist:37i9dQZF1DXcBWIGoYBM5M',
        mandatoryTracks: [
          { positionRange: { max: 2, min: 5 }, uri: 'spotify:track:4uLU6hMCjMI75M1A2tKUQC' }
        ],
        name: 'Bad Range'
      });

      expect(result.success).toBe(false);
    });
  });

  describe('SearchSpotifyRequestSchema', () => {
    it('defaults limit to 10 and rejects limits above Spotify 2026 cap (10)', () => {
      const valid = SearchSpotifyRequestSchema.parse({
        query: 'Animals As Leaders',
        type: 'track'
      });
      expect(valid.limit).toBe(10);

      const overLimit = SearchSpotifyRequestSchema.safeParse({
        limit: 11,
        query: 'Plini',
        type: 'artist'
      });
      expect(overLimit.success).toBe(false);
    });
  });

  describe('AuthenticateWithSpotifyRequestSchema', () => {
    it('enforces PKCE code_verifier length between 43 and 128', () => {
      const tooShort = AuthenticateWithSpotifyRequestSchema.safeParse({
        code: 'abc',
        codeVerifier: 'short',
        redirectUri: 'http://127.0.0.1:8000/callback'
      });
      expect(tooShort.success).toBe(false);

      const valid = AuthenticateWithSpotifyRequestSchema.safeParse({
        code: 'abc',
        codeVerifier: 'a'.repeat(64),
        redirectUri: 'http://127.0.0.1:8000/callback'
      });
      expect(valid.success).toBe(true);
    });
  });

  describe('CurationDiffSchema & ActivityRunSchema', () => {
    it('preserves AI reasoning and decisionConfidence', () => {
      const diff = CurationDiffSchema.parse({
        added: [
          {
            artist: 'Animals As Leaders',
            decisionConfidence: 0.94,
            name: 'CAFO',
            reason: 'ai_suggestion',
            reasoning: '100% instrumental progressive metal matching the playlist vibe.',
            uri: 'spotify:track:4uLU6hMCjMI75M1A2tKUQC'
          }
        ],
        keptMandatory: [],
        removed: [],
        stats: { current: 20, estimatedSpotifyWrites: 2, final: 21, target: 25 }
      });

      expect(diff.added[0]?.reasoning).toContain('100% instrumental');
      expect(diff.added[0]?.decisionConfidence).toBe(0.94);

      const run = ActivityRunSchema.parse({
        completedAt: '2026-12-30T00:00:00.000Z',
        createdAt: '2026-12-29T23:59:00.000Z',
        diff,
        id: 'run_123',
        kind: 'curation',
        playlistId: 'spotify:playlist:37i9dQZF1DXcBWIGoYBM5M',
        playlistName: 'Instrumental Prog',
        progress: 100,
        state: 'completed',
        step: 'Done'
      });

      expect(run.diff?.added[0]?.decisionConfidence).toBe(0.94);
    });
  });

  describe('BlacklistEntrySchema', () => {
    it('accepts permanent user_rejected entry with null expiresAt', () => {
      const entry = BlacklistEntrySchema.parse({
        artist: 'Test Artist',
        createdAt: '2026-12-30T00:00:00.000Z',
        expiresAt: null,
        name: 'Test Track',
        reason: 'user_rejected',
        uri: 'spotify:track:4uLU6hMCjMI75M1A2tKUQC'
      });
      expect(entry.expiresAt).toBeNull();
    });
  });

  describe('SearchResultSchema', () => {
    it('coerces null imageUrl and optional strings from callable JSON serialization to undefined', () => {
      const result = SearchResultSchema.parse({
        artist: null,
        description: null,
        imageUrl: null,
        name: 'Indie Lofi Artist',
        owner: null,
        ownerId: null,
        type: 'artist',
        uri: 'spotify:artist:1234567890abcdef'
      });

      expect(result.imageUrl).toBeUndefined();
      expect(result.artist).toBeUndefined();
      expect(result.description).toBeUndefined();
    });
  });
});
