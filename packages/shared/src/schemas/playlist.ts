import { z } from 'zod';

import {
  DEFAULT_AI_MODEL,
  MAX_PLAYLIST_TRACKS_TARGET,
  REORDER_MODES,
  SIZE_LIMIT_STRATEGIES,
  SUPPORTED_AI_MODELS
} from '../constants.js';
import {
  MandatoryTrackSchema,
  SearchResultSchema,
  SpotifyPlaylistUriSchema,
  SpotifyTrackUriSchema
} from './tracks.js';

export const AiModelSchema = z.enum(SUPPORTED_AI_MODELS);
export type AiModel = z.infer<typeof AiModelSchema>;

export const ReorderModeSchema = z.enum(REORDER_MODES);
export type ReorderMode = z.infer<typeof ReorderModeSchema>;

export const SizeLimitStrategySchema = z.enum(SIZE_LIMIT_STRATEGIES);
export type SizeLimitStrategy = z.infer<typeof SizeLimitStrategySchema>;

export const AiGenerationConfigSchema = z.object({
  enabled: z.boolean().default(true),
  enableDecisionVerification: z.boolean().default(true),
  isInstrumentalOnly: z.boolean().default(false),
  model: AiModelSchema.default(DEFAULT_AI_MODEL),
  tracksToAdd: z.number().int().min(0).max(50).default(10)
});

export type AiGenerationConfig = z.infer<typeof AiGenerationConfigSchema>;

export const CurationRulesSchema = z.object({
  allowExplicit: z.boolean().default(true),
  maxTrackAgeDays: z.number().int().min(1).max(3650).default(90),
  maxTracksPerArtist: z.number().int().min(1).max(20).default(2),
  removeDuplicates: z.boolean().default(true),
  reorderMode: ReorderModeSchema.default('smart_diff'),
  sizeLimitStrategy: SizeLimitStrategySchema.default('drop_oldest')
});

export type CurationRules = z.infer<typeof CurationRulesSchema>;

export const PlaylistSettingsSchema = z.object({
  referenceArtists: z.array(SearchResultSchema).max(20).default([]),
  spotifyDescription: z.string().max(1000).optional(),
  targetTotalTracks: z.number().int().min(5).max(MAX_PLAYLIST_TRACKS_TARGET).default(50),
  vibePrompt: z.string().max(2000).default('')
});

export type PlaylistSettings = z.infer<typeof PlaylistSettingsSchema>;

export const PlaylistConfigSchema = z
  .object({
    aiGeneration: AiGenerationConfigSchema.default({
      enabled: true,
      enableDecisionVerification: true,
      isInstrumentalOnly: false,
      model: DEFAULT_AI_MODEL,
      tracksToAdd: 10
    }),
    createdAt: z.iso.datetime().optional(),
    curationRules: CurationRulesSchema.default({
      allowExplicit: true,
      maxTrackAgeDays: 90,
      maxTracksPerArtist: 2,
      removeDuplicates: true,
      reorderMode: 'smart_diff',
      sizeLimitStrategy: 'drop_oldest'
    }),
    id: SpotifyPlaylistUriSchema,
    imageUrl: z.url().nullable().optional(),
    lastCuratedAt: z.iso.datetime().nullable().optional(),
    mandatoryTracks: z.array(MandatoryTrackSchema).max(100).default([]),
    name: z.string().min(1, 'Playlist name is required').max(200),
    settings: PlaylistSettingsSchema.default({
      referenceArtists: [],
      targetTotalTracks: 50,
      vibePrompt: ''
    }),
    updatedAt: z.iso.datetime().optional()
  })
  .superRefine((data, ctx) => {
    const aiTracks = data.aiGeneration.enabled ? data.aiGeneration.tracksToAdd : 0;
    const minTarget = aiTracks + data.mandatoryTracks.length;

    if (data.settings.targetTotalTracks < minTarget) {
      ctx.addIssue({
        code: 'custom',
        message: `Target tracks (${data.settings.targetTotalTracks}) must be at least AI tracks (${aiTracks}) + VIP tracks (${data.mandatoryTracks.length})`,
        path: ['settings', 'targetTotalTracks']
      });
    }

    data.mandatoryTracks.forEach((track, index) => {
      if (track.positionRange.max > data.settings.targetTotalTracks) {
        ctx.addIssue({
          code: 'custom',
          message: `VIP max position (${track.positionRange.max}) exceeds target tracks (${data.settings.targetTotalTracks})`,
          path: ['mandatoryTracks', index, 'positionRange', 'max']
        });
      }
    });
  });

export type PlaylistConfig = z.infer<typeof PlaylistConfigSchema>;

export const BlacklistReasonSchema = z.enum(['user_rejected', 'expired_cooldown']);
export type BlacklistReason = z.infer<typeof BlacklistReasonSchema>;

export const BlacklistEntrySchema = z.object({
  artist: z.string().min(1),
  createdAt: z.iso.datetime(),
  expiresAt: z.iso.datetime().nullable(),
  imageUrl: z.preprocess((val) => (val === null ? undefined : val), z.url().optional()),
  name: z.string().min(1),
  reason: BlacklistReasonSchema,
  uri: SpotifyTrackUriSchema
});

export type BlacklistEntry = z.infer<typeof BlacklistEntrySchema>;
