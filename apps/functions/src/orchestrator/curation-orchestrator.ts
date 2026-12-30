import {
  ActivityRun,
  ApplyCurationRequest,
  ApplyCurationResponse,
  BlacklistEntry,
  buildCurationPrompt,
  COOLDOWN_DAYS_DEFAULT,
  CurationDiff,
  CurationEstimate,
  normalizeSpotifyUri,
  PLAN_TTL_HOURS,
  PlaylistConfig,
  PlaylistHealth,
  QuickCleanupResponse,
  RemovalReason,
  TrackItem
} from '@smart-spotify-curator/shared';
import { HttpsError } from 'firebase-functions/v2/https';
import { randomUUID } from 'node:crypto';

import { GeminiCuratorService } from '../ai/gemini-curator-service.js';
import { GeminiDecisionVerifier } from '../ai/gemini-decision-verifier.js';
import { SmartTrackMatcher } from '../ai/smart-track-matcher.js';
import { calculateCurationDiff } from '../domain/diff-calculator.js';
import { calculatePlaylistHealth } from '../domain/health-calculator.js';
import { planAtomicBatchUpdate, planSmartDiffUpdate } from '../domain/reorder-planner.js';
import { arrangePlaylist } from '../domain/slot-manager.js';
import { cleanTracks } from '../domain/track-cleaner.js';
import { AiCandidateTrack, DomainTrack } from '../domain/types.js';
import { BlacklistRepository } from '../repositories/blacklist-repository.js';
import { ExpirablePlan, PlanRepository } from '../repositories/plan-repository.js';
import { PlaylistRepository } from '../repositories/playlist-repository.js';
import { RunRepository } from '../repositories/run-repository.js';
import { SecretsRepository } from '../repositories/secrets-repository.js';
import { TrackAgeRepository } from '../repositories/track-age-repository.js';
import { SpotifyClient } from '../spotify/spotify-client.js';

export interface OrchestratorDeps {
  blacklistRepo?: typeof BlacklistRepository;
  createCuratorService?: () => GeminiCuratorService;
  createDecisionVerifier?: () => GeminiDecisionVerifier;
  now?: () => Date;
  planRepo?: typeof PlanRepository;
  playlistRepo?: typeof PlaylistRepository;
  runRepo?: typeof RunRepository;
  trackAgeRepo?: typeof TrackAgeRepository;
  withSpotify?: <T>(uid: string, fn: (client: SpotifyClient) => Promise<T>) => Promise<T>;
}

export interface StoredCurationPlan extends ExpirablePlan {
  aiTracks: SerializableAiTrack[];
  config: PlaylistConfig;
  createdAt: string;
  currentTracks: TrackItem[];
  initialRemovalReasons: Record<string, RemovalReason>;
  planId: string;
  playlistId: string;
  survivingTracks: SerializableDomainTrack[];
}

interface SerializableAiTrack extends Omit<AiCandidateTrack, 'addedAt'> {
  addedAt: string;
}

interface SerializableDomainTrack extends Omit<DomainTrack, 'effectiveAddedAt'> {
  effectiveAddedAt: string;
}

export class CurationOrchestrator {
  private readonly blacklistRepo: typeof BlacklistRepository;
  private readonly createCuratorService: () => GeminiCuratorService;
  private readonly createDecisionVerifier: () => GeminiDecisionVerifier;
  private readonly now: () => Date;
  private readonly planRepo: typeof PlanRepository;
  private readonly playlistRepo: typeof PlaylistRepository;
  private readonly runRepo: typeof RunRepository;
  private readonly trackAgeRepo: typeof TrackAgeRepository;
  private readonly withSpotify: <T>(
    uid: string,
    fn: (client: SpotifyClient) => Promise<T>
  ) => Promise<T>;

  constructor(deps: OrchestratorDeps = {}) {
    this.blacklistRepo = deps.blacklistRepo ?? BlacklistRepository;
    this.createCuratorService = deps.createCuratorService ?? (() => new GeminiCuratorService());
    this.createDecisionVerifier =
      deps.createDecisionVerifier ?? (() => new GeminiDecisionVerifier());
    this.now = deps.now ?? (() => new Date());
    this.planRepo = deps.planRepo ?? PlanRepository;
    this.playlistRepo = deps.playlistRepo ?? PlaylistRepository;
    this.runRepo = deps.runRepo ?? RunRepository;
    this.trackAgeRepo = deps.trackAgeRepo ?? TrackAgeRepository;
    this.withSpotify =
      deps.withSpotify ?? ((uid, fn) => SecretsRepository.withAuthorizedSpotifyClient(uid, fn));
  }

  public async applyCuration(
    uid: string,
    input: ApplyCurationRequest
  ): Promise<ApplyCurationResponse> {
    await this.playlistRepo.acquireLock(uid, input.playlistId);

    const runId = randomUUID();
    let runCreated = false;

    try {
      const plan = await this.planRepo.get<StoredCurationPlan>(uid, input.planId);
      if (!plan) {
        throw new HttpsError(
          'not-found',
          'Curation plan expired or not found. Run simulate again.'
        );
      }
      if (plan.playlistId !== input.playlistId) {
        throw new HttpsError('invalid-argument', 'Plan does not match target playlist.');
      }

      const now = this.now();
      const run: ActivityRun = {
        createdAt: now.toISOString(),
        id: runId,
        kind: 'curation',
        playlistId: plan.config.id,
        playlistName: plan.config.name,
        progress: 10,
        state: 'running',
        step: 'Preparing curation plan...'
      };
      await this.runRepo.create(uid, run);
      runCreated = true;

      const excludedSet = new Set(
        [...input.excludedAiTrackUris, ...input.bannedAiTrackUris].map((u) =>
          normalizeSpotifyUri(u)
        )
      );
      const bannedSet = new Set(input.bannedAiTrackUris.map((u) => normalizeSpotifyUri(u)));

      const allAiTracks = plan.aiTracks.map(deserializeAiTrack);
      const keptAiTracks = allAiTracks.filter((t) => !excludedSet.has(t.normalizedUri));
      const survivingTracks = plan.survivingTracks.map(deserializeDomainTrack);

      const currentUris = plan.currentTracks.map((t) => t.uri);

      const finalTrackUris = arrangePlaylist({
        aiTracks: keptAiTracks,
        currentUris,
        mandatoryTracks: plan.config.mandatoryTracks,
        reorderMode: plan.config.curationRules.reorderMode,
        sizeLimitStrategy: plan.config.curationRules.sizeLimitStrategy,
        survivingTracks,
        targetTotalTracks: plan.config.settings.targetTotalTracks
      });
      const estimatedSpotifyWrites = await this.executeSpotifyUpdate(
        uid,
        plan.config,
        currentUris,
        finalTrackUris,
        runId
      );

      const initialReasons = new Map<string, RemovalReason>(
        Object.entries(plan.initialRemovalReasons)
      );
      const { diff } = calculateCurationDiff({
        aiTracks: keptAiTracks,
        currentTracks: plan.currentTracks,
        estimatedSpotifyWrites,
        finalTrackUris,
        initialRemovalReasons: initialReasons,
        mandatoryTracks: plan.config.mandatoryTracks,
        survivingTracks,
        targetTotalTracks: plan.config.settings.targetTotalTracks
      });

      await this.persistBlacklistAndAges({
        allAiTracks,
        bannedSet,
        config: plan.config,
        currentTracks: plan.currentTracks,
        diff,
        finalTrackUris,
        now,
        uid
      });

      await this.planRepo.delete(uid, input.planId);
      await this.playlistRepo.updateLastCuratedAt(uid, plan.config.id, now.toISOString());
      await this.runRepo.complete(uid, runId, diff);

      return { diff, runId, status: 'completed' };
    } catch (error) {
      if (runCreated) {
        await this.runRepo.fail(
          uid,
          runId,
          error instanceof Error ? error.message : 'Curation apply failed'
        );
      }
      throw error;
    } finally {
      await this.playlistRepo.releaseLock(uid, input.playlistId);
    }
  }

  public async getPlaylistOverview(uid: string, playlistUri: string): Promise<PlaylistHealth> {
    const config = await this.playlistRepo.getById(uid, playlistUri);
    if (!config) {
      throw new HttpsError('not-found', 'Playlist configuration not found.');
    }

    const trackAges = await this.trackAgeRepo.getTrackAges(uid, playlistUri);
    const { metadata, tracks } = await this.withSpotify(uid, async (client) => {
      const [meta, items] = await Promise.all([
        client.getPlaylistDetails(playlistUri),
        client.getPlaylistItems(playlistUri)
      ]);
      return { metadata: meta, tracks: items };
    });

    return calculatePlaylistHealth({
      config,
      metadata,
      now: this.now(),
      trackAges,
      tracks
    });
  }

  public async quickCleanup(uid: string, playlistUri: string): Promise<QuickCleanupResponse> {
    await this.playlistRepo.acquireLock(uid, playlistUri);
    const runId = randomUUID();
    let runCreated = false;

    try {
      const config = await this.playlistRepo.getById(uid, playlistUri);
      if (!config) {
        throw new HttpsError('not-found', 'Playlist configuration not found.');
      }

      const now = this.now();
      await this.runRepo.create(uid, {
        createdAt: now.toISOString(),
        id: runId,
        kind: 'quick_cleanup',
        playlistId: config.id,
        playlistName: config.name,
        progress: 15,
        state: 'running',
        step: 'Fetching playlist tracks...'
      });
      runCreated = true;

      const trackAges = await this.trackAgeRepo.getTrackAges(uid, playlistUri);
      const currentTracks = await this.withSpotify(uid, (client) =>
        client.getPlaylistItems(playlistUri)
      );

      await this.runRepo.updateProgress(uid, runId, 45, 'Cleaning tracks...');
      const cleaned = cleanTracks({ config, currentTracks, now, trackAges });

      const currentUris = currentTracks.map((t) => t.uri);

      const finalTrackUris = arrangePlaylist({
        aiTracks: [],
        currentUris,
        mandatoryTracks: config.mandatoryTracks,
        reorderMode: config.curationRules.reorderMode,
        sizeLimitStrategy: config.curationRules.sizeLimitStrategy,
        survivingTracks: cleaned.surviving,
        targetTotalTracks: config.settings.targetTotalTracks
      });
      const estimatedSpotifyWrites = await this.executeSpotifyUpdate(
        uid,
        config,
        currentUris,
        finalTrackUris,
        runId
      );

      const { diff } = calculateCurationDiff({
        aiTracks: [],
        currentTracks,
        estimatedSpotifyWrites,
        finalTrackUris,
        initialRemovalReasons: cleaned.removalReasonMap,
        mandatoryTracks: config.mandatoryTracks,
        survivingTracks: cleaned.surviving,
        targetTotalTracks: config.settings.targetTotalTracks
      });

      await this.persistBlacklistAndAges({
        allAiTracks: [],
        bannedSet: new Set(),
        config,
        currentTracks,
        diff,
        finalTrackUris,
        now,
        uid
      });

      await this.playlistRepo.updateLastCuratedAt(uid, config.id, now.toISOString());
      await this.runRepo.complete(uid, runId, diff);

      return { diff, runId, status: 'completed' };
    } catch (error) {
      if (runCreated) {
        await this.runRepo.fail(
          uid,
          runId,
          error instanceof Error ? error.message : 'Quick cleanup failed'
        );
      }
      throw error;
    } finally {
      await this.playlistRepo.releaseLock(uid, playlistUri);
    }
  }

  public async simulateCuration(uid: string, playlistUri: string): Promise<CurationEstimate> {
    const config = await this.playlistRepo.getById(uid, playlistUri);
    if (!config) {
      throw new HttpsError('not-found', 'Playlist configuration not found.');
    }

    const now = this.now();
    const [blacklistEntries, trackAges, currentTracks] = await Promise.all([
      this.blacklistRepo.getActiveEntries(uid, playlistUri, now),
      this.trackAgeRepo.getTrackAges(uid, playlistUri),
      this.withSpotify(uid, (client) => client.getPlaylistItems(playlistUri))
    ]);

    const cleaned = cleanTracks({ config, currentTracks, now, trackAges });
    const warnings: string[] = [];

    if (cleaned.hasLocalTracks || cleaned.hasEpisodes) {
      warnings.push(
        'Playlist contains local files or podcast episodes which will be removed on apply.'
      );
    }
    if (config.curationRules.reorderMode === 'full_shuffle') {
      warnings.push(
        'Full Shuffle mode replaces playlist items in batches of 100 and resets Spotify added_at timestamps (ages are tracked in Firestore).'
      );
    }

    let aiTracks: AiCandidateTrack[] = [];
    if (config.aiGeneration.enabled) {
      const vipSet = new Set(config.mandatoryTracks.map((m) => normalizeSpotifyUri(m.uri)));
      const survivingNonVip = cleaned.surviving.filter((t) => !vipSet.has(t.normalizedUri));
      const currentFill = vipSet.size + survivingNonVip.length;
      const neededToTarget = Math.max(0, config.settings.targetTotalTracks - currentFill);
      const neededCount = Math.max(config.aiGeneration.tracksToAdd, neededToTarget);

      if (neededCount > 0) {
        const excludedSignatures = [
          ...currentTracks.map((t) => `${t.artist} - ${t.name}`),
          ...blacklistEntries.map((b) => `${b.artist} - ${b.name}`)
        ];
        const overFetchCount = Math.max(neededCount + 8, Math.ceil(neededCount * 1.5));
        const curator = this.createCuratorService();
        const suggestions = await curator.generateTrackSuggestions({
          config,
          count: overFetchCount,
          excludedSignatures
        });

        const existingUris = new Set(currentTracks.map((t) => normalizeSpotifyUri(t.uri)));
        const blacklistedUris = new Set(blacklistEntries.map((b) => normalizeSpotifyUri(b.uri)));
        const initialArtistCounts = new Map<string, number>();
        for (const t of cleaned.surviving) {
          initialArtistCounts.set(
            t.primaryArtistKey,
            (initialArtistCounts.get(t.primaryArtistKey) ?? 0) + 1
          );
        }

        const playlistBrief = buildCurationPrompt({
          allowExplicit: config.curationRules.allowExplicit,
          isInstrumentalOnly: config.aiGeneration.isInstrumentalOnly,
          playlistName: config.name,
          referenceArtists: config.settings.referenceArtists,
          spotifyDescription: config.settings.spotifyDescription,
          vibePrompt: config.settings.vibePrompt
        });

        aiTracks = await this.withSpotify(uid, async (spotifyClient) => {
          const matcher = new SmartTrackMatcher(spotifyClient, this.createDecisionVerifier());
          return matcher.matchSuggestions({
            blacklistedUris,
            config,
            existingUris,
            initialArtistCounts,
            neededCount,
            playlistBrief,
            suggestions
          });
        });

        if (aiTracks.length < neededCount) {
          warnings.push(
            `AI matched ${aiTracks.length} of ${neededCount} requested tracks after filtering and verification.`
          );
        }
      }
    }

    const currentUris = currentTracks.map((t) => t.uri);

    const finalTrackUris = arrangePlaylist({
      aiTracks,
      currentUris,
      mandatoryTracks: config.mandatoryTracks,
      reorderMode: config.curationRules.reorderMode,
      sizeLimitStrategy: config.curationRules.sizeLimitStrategy,
      survivingTracks: cleaned.surviving,
      targetTotalTracks: config.settings.targetTotalTracks
    });
    const estimatedSpotifyWrites =
      config.curationRules.reorderMode === 'full_shuffle'
        ? planAtomicBatchUpdate(finalTrackUris).estimatedSpotifyWrites
        : planSmartDiffUpdate(currentUris, finalTrackUris).estimatedSpotifyWrites;

    const { breakdown, diff } = calculateCurationDiff({
      aiTracks,
      currentTracks,
      estimatedSpotifyWrites,
      finalTrackUris,
      initialRemovalReasons: cleaned.removalReasonMap,
      mandatoryTracks: config.mandatoryTracks,
      survivingTracks: cleaned.surviving,
      targetTotalTracks: config.settings.targetTotalTracks
    });

    const planId = randomUUID();
    const expiresAt = new Date(now.getTime() + PLAN_TTL_HOURS * 3_600_000).toISOString();

    const storedPlan: StoredCurationPlan = {
      aiTracks: aiTracks.map(serializeAiTrack),
      config,
      createdAt: now.toISOString(),
      currentTracks,
      expiresAt,
      initialRemovalReasons: Object.fromEntries(cleaned.removalReasonMap.entries()),
      planId,
      playlistId: config.id,
      survivingTracks: cleaned.surviving.map(serializeDomainTrack)
    };

    await this.planRepo.save(uid, planId, storedPlan);

    return {
      breakdown,
      diff,
      expiresAt,
      hasEpisodes: cleaned.hasEpisodes,
      hasLocalTracks: cleaned.hasLocalTracks,
      planId,
      playlistId: config.id,
      reorderMode: config.curationRules.reorderMode,
      warnings
    };
  }

  private async executeSpotifyUpdate(
    uid: string,
    config: PlaylistConfig,
    currentUris: readonly string[],
    finalTrackUris: readonly string[],
    runId: string
  ): Promise<number> {
    await this.runRepo.updateProgress(uid, runId, 60, 'Updating Spotify playlist...');

    if (config.curationRules.reorderMode === 'full_shuffle') {
      const atomicPlan = planAtomicBatchUpdate(finalTrackUris);
      await this.withSpotify(uid, (client) =>
        client.replacePlaylistItems(config.id, [...finalTrackUris])
      );
      return atomicPlan.estimatedSpotifyWrites;
    }

    const diffPlan = planSmartDiffUpdate(currentUris, finalTrackUris);
    if (diffPlan.estimatedSpotifyWrites === 0) {
      return 0;
    }

    await this.withSpotify(uid, async (client) => {
      if (diffPlan.urisToRemove.length > 0) {
        await client.removePlaylistItems(config.id, diffPlan.urisToRemove);
      }
      if (diffPlan.urisToAdd.length > 0) {
        await client.addPlaylistItems(config.id, diffPlan.urisToAdd);
      }
      for (const move of diffPlan.moves) {
        await client.reorderPlaylistItems(
          config.id,
          move.rangeStart,
          move.insertBefore,
          move.rangeLength
        );
      }
    });

    return diffPlan.estimatedSpotifyWrites;
  }

  private async persistBlacklistAndAges(params: {
    allAiTracks: readonly AiCandidateTrack[];
    bannedSet: ReadonlySet<string>;
    config: PlaylistConfig;
    currentTracks: readonly TrackItem[];
    diff: CurationDiff;
    finalTrackUris: readonly string[];
    now: Date;
    uid: string;
  }): Promise<void> {
    const { allAiTracks, bannedSet, config, currentTracks, diff, finalTrackUris, now, uid } =
      params;
    const nowIso = now.toISOString();
    const cooldownExpiresAt = new Date(
      now.getTime() + COOLDOWN_DAYS_DEFAULT * 86_400_000
    ).toISOString();

    const blacklistEntries: BlacklistEntry[] = [];

    for (const aiTrack of allAiTracks) {
      if (bannedSet.has(aiTrack.normalizedUri)) {
        blacklistEntries.push({
          artist: aiTrack.artist,
          createdAt: nowIso,
          expiresAt: null,
          imageUrl: aiTrack.imageUrl,
          name: aiTrack.name,
          reason: 'user_rejected',
          uri: aiTrack.uri
        });
      }
    }

    for (const removed of diff.removed) {
      if (removed.reason === 'expired' && removed.uri.startsWith('spotify:track:')) {
        blacklistEntries.push({
          artist: removed.artist,
          createdAt: nowIso,
          expiresAt: cooldownExpiresAt,
          imageUrl: removed.imageUrl,
          name: removed.name,
          reason: 'expired_cooldown',
          uri: removed.uri
        });
      }
    }

    if (blacklistEntries.length > 0) {
      await this.blacklistRepo.addEntries(uid, config.id, blacklistEntries);
    }

    const existingAges = await this.trackAgeRepo.getTrackAges(uid, config.id);
    const currentAddedMap = new Map(
      currentTracks.map((t) => [normalizeSpotifyUri(t.uri), t.addedAt])
    );

    const nextAges: Record<string, string> = {};
    for (const uri of finalTrackUris) {
      const norm = normalizeSpotifyUri(uri);
      nextAges[norm] = existingAges[norm] ?? currentAddedMap.get(norm) ?? nowIso;
    }

    await this.trackAgeRepo.syncTrackAges(uid, config.id, nextAges);
  }
}

function deserializeAiTrack(track: SerializableAiTrack): AiCandidateTrack {
  return {
    ...track,
    addedAt: new Date(track.addedAt)
  };
}

function deserializeDomainTrack(track: SerializableDomainTrack): DomainTrack {
  return {
    ...track,
    effectiveAddedAt: new Date(track.effectiveAddedAt)
  };
}

function serializeAiTrack(track: AiCandidateTrack): SerializableAiTrack {
  return {
    ...track,
    addedAt: track.addedAt.toISOString()
  };
}

function serializeDomainTrack(track: DomainTrack): SerializableDomainTrack {
  return {
    ...track,
    effectiveAddedAt: track.effectiveAddedAt.toISOString()
  };
}
