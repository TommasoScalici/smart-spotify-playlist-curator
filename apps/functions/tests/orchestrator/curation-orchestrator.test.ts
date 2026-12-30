import { PlaylistConfigSchema, TrackItem } from '@smart-spotify-curator/shared';
import { describe, expect, it, vi } from 'vitest';

import { GeminiCuratorService } from '../../src/ai/gemini-curator-service.js';
import { GeminiDecisionVerifier } from '../../src/ai/gemini-decision-verifier.js';
import {
  CurationOrchestrator,
  OrchestratorDeps,
  StoredCurationPlan
} from '../../src/orchestrator/curation-orchestrator.js';
import { SpotifyClient } from '../../src/spotify/spotify-client.js';

describe('CurationOrchestrator', () => {
  it('simulates curation, saves TTL plan, and applies with exclusions, permanent blacklist, and LIS updates', async () => {
    const now = new Date('2026-12-30T12:00:00.000Z');
    const config = PlaylistConfigSchema.parse({
      aiGeneration: { enabled: true, model: 'gemini-helium', tracksToAdd: 2 },
      curationRules: { maxTrackAgeDays: 30, reorderMode: 'smart_diff' },
      id: 'spotify:playlist:37i9dQZF1DXcBWIGoYBM5M',
      name: 'Instrumental Prog',
      settings: { targetTotalTracks: 10 }
    });

    const currentTracks: TrackItem[] = [
      {
        addedAt: '2026-12-20T00:00:00.000Z',
        album: 'A',
        artist: 'Plini',
        artists: ['Plini'],
        durationMs: 220_000,
        explicit: false,
        isEpisode: false,
        isLocal: false,
        name: 'Keep Track',
        popularity: 60,
        uri: 'spotify:track:keep111111111111111111'
      },
      {
        addedAt: '2026-01-01T00:00:00.000Z',
        album: 'B',
        artist: 'Old Band',
        artists: ['Old Band'],
        durationMs: 200_000,
        explicit: false,
        isEpisode: false,
        isLocal: false,
        name: 'Expired Track',
        popularity: 40,
        uri: 'spotify:track:old1111111111111111111'
      }
    ];

    const savedPlans = new Map<string, StoredCurationPlan>();
    const blacklistAddMock = vi.fn();
    const syncAgesMock = vi.fn();
    const removeItemsMock = vi.fn().mockResolvedValue('snap1');
    const addItemsMock = vi.fn().mockResolvedValue('snap2');
    const reorderItemsMock = vi.fn().mockResolvedValue('snap3');

    const mockSpotify = {
      addPlaylistItems: addItemsMock,
      getPlaylistItems: vi.fn().mockResolvedValue(currentTracks),
      removePlaylistItems: removeItemsMock,
      reorderPlaylistItems: reorderItemsMock,
      search: vi.fn().mockImplementation(async (q: string) => {
        if (q.includes('Keep AI')) {
          return [
            {
              artist: 'Intervals',
              durationMs: 240_000,
              explicit: false,
              name: 'Keep AI',
              type: 'track',
              uri: 'spotify:track:aikeep1111111111111111'
            }
          ];
        }
        return [
          {
            artist: 'Ban Artist',
            durationMs: 240_000,
            explicit: false,
            name: 'Ban AI',
            type: 'track',
            uri: 'spotify:track:aiban11111111111111111'
          }
        ];
      })
    } as unknown as SpotifyClient;

    const orchestrator = new CurationOrchestrator({
      blacklistRepo: {
        addEntries: blacklistAddMock,
        getActiveEntries: vi.fn().mockResolvedValue([])
      },
      createCuratorService: () =>
        ({
          generateTrackSuggestions: vi.fn().mockResolvedValue([
            { artist: 'Intervals', reasoning: 'Great prog riff.', track: 'Keep AI' },
            { artist: 'Ban Artist', reasoning: 'User will ban this.', track: 'Ban AI' }
          ])
        }) as unknown as GeminiCuratorService,
      createDecisionVerifier: () =>
        ({
          verifyTrackCandidate: vi.fn().mockResolvedValue({
            accepted: true,
            confidence: 0.9,
            fitsVibeScore: 0.9
          })
        }) as unknown as GeminiDecisionVerifier,
      now: () => now,
      planRepo: {
        delete: vi.fn(async (_uid: string, planId: string) => {
          savedPlans.delete(planId);
        }),
        get: vi.fn(async (_uid: string, planId: string) => savedPlans.get(planId) ?? null),
        save: vi.fn(async (_uid: string, planId: string, plan: unknown) => {
          savedPlans.set(planId, plan as StoredCurationPlan);
        })
      } as unknown as OrchestratorDeps['planRepo'],
      playlistRepo: {
        acquireLock: vi.fn().mockResolvedValue(undefined),
        getById: vi.fn().mockResolvedValue(config),
        list: vi.fn().mockResolvedValue([config]),
        releaseLock: vi.fn().mockResolvedValue(undefined),
        updateLastCuratedAt: vi.fn().mockResolvedValue(undefined)
      },
      runRepo: {
        complete: vi.fn().mockResolvedValue(undefined),
        create: vi.fn().mockResolvedValue(undefined),
        fail: vi.fn().mockResolvedValue(undefined),
        updateProgress: vi.fn().mockResolvedValue(undefined)
      },
      trackAgeRepo: {
        getTrackAges: vi.fn().mockResolvedValue({}),
        syncTrackAges: syncAgesMock
      },
      withSpotify: async (_uid, fn) => fn(mockSpotify)
    });

    const estimate = await orchestrator.simulateCuration('spotify_user1', config.id);
    expect(estimate.breakdown.expired).toBe(1);
    expect(estimate.breakdown.aiAdded).toBe(2);
    expect(savedPlans.has(estimate.planId)).toBe(true);

    const applied = await orchestrator.applyCuration('spotify_user1', {
      bannedAiTrackUris: ['spotify:track:aiban11111111111111111'],
      excludedAiTrackUris: [],
      planId: estimate.planId,
      playlistId: config.id
    });

    expect(applied.status).toBe('completed');
    expect(applied.diff.added.map((a) => a.uri)).toEqual(['spotify:track:aikeep1111111111111111']);
    expect(applied.diff.removed.map((r) => r.reason)).toEqual(['expired']);
    expect(removeItemsMock).toHaveBeenCalledWith(config.id, [
      'spotify:track:old1111111111111111111'
    ]);
    expect(addItemsMock).toHaveBeenCalledWith(config.id, ['spotify:track:aikeep1111111111111111']);
    expect(blacklistAddMock).toHaveBeenCalledTimes(1);
    const savedBlacklist = blacklistAddMock.mock.calls[0]?.[2];
    expect(savedBlacklist).toHaveLength(2); // 1 user_rejected + 1 expired_cooldown
    expect(syncAgesMock).toHaveBeenCalledTimes(1);
  });
});
