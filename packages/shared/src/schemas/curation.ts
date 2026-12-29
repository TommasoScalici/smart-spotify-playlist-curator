import { z } from 'zod';

import { ReorderModeSchema } from './playlist.js';
import {
  AddedTrackDiffSchema,
  KeptMandatoryTrackSchema,
  RemovedTrackDiffSchema,
  SpotifyPlaylistUriSchema
} from './tracks.js';

export const CurationDiffSchema = z.object({
  added: z.array(AddedTrackDiffSchema),
  keptMandatory: z.array(KeptMandatoryTrackSchema),
  removed: z.array(RemovedTrackDiffSchema),
  stats: z.object({
    current: z.number().int().nonnegative(),
    estimatedSpotifyWrites: z.number().int().nonnegative(),
    final: z.number().int().nonnegative(),
    target: z.number().int().min(1)
  })
});

export type CurationDiff = z.infer<typeof CurationDiffSchema>;

export const CurationEstimateSchema = z.object({
  breakdown: z.object({
    aiAdded: z.number().int().nonnegative(),
    artistLimit: z.number().int().nonnegative(),
    duplicates: z.number().int().nonnegative(),
    expired: z.number().int().nonnegative(),
    sizeLimit: z.number().int().nonnegative(),
    unsupportedFormat: z.number().int().nonnegative(),
    vipReadded: z.number().int().nonnegative()
  }),
  diff: CurationDiffSchema,
  expiresAt: z.iso.datetime(),
  hasEpisodes: z.boolean(),
  hasLocalTracks: z.boolean(),
  planId: z.string().min(1),
  playlistId: SpotifyPlaylistUriSchema,
  reorderMode: ReorderModeSchema,
  warnings: z.array(z.string()).default([])
});

export type CurationEstimate = z.infer<typeof CurationEstimateSchema>;

export const PlaylistHealthSchema = z.object({
  averageTrackAgeDays: z.number().nonnegative(),
  description: z.string().optional(),
  duplicateCount: z.number().int().nonnegative(),
  expiredCount: z.number().int().nonnegative(),
  expiringSoonCount: z.number().int().nonnegative(),
  followers: z.number().int().nonnegative(),
  imageUrl: z.url().nullable().optional(),
  lastUpdated: z.iso.datetime(),
  name: z.string(),
  playlistId: SpotifyPlaylistUriSchema,
  targetTracks: z.number().int().min(1),
  topArtists: z
    .array(
      z.object({
        artist: z.string(),
        count: z.number().int().min(1)
      })
    )
    .max(8),
  totalTracks: z.number().int().nonnegative(),
  uniqueArtistsCount: z.number().int().nonnegative(),
  vipPresentCount: z.number().int().nonnegative(),
  vipTotalCount: z.number().int().nonnegative()
});

export type PlaylistHealth = z.infer<typeof PlaylistHealthSchema>;

export const RunStateSchema = z.enum(['running', 'completed', 'error']);
export type RunState = z.infer<typeof RunStateSchema>;

export const RunKindSchema = z.enum(['curation', 'quick_cleanup']);
export type RunKind = z.infer<typeof RunKindSchema>;

export const ActivityRunSchema = z.object({
  completedAt: z.iso.datetime().nullable().optional(),
  createdAt: z.iso.datetime(),
  diff: CurationDiffSchema.optional(),
  error: z.string().optional(),
  id: z.string().min(1),
  kind: RunKindSchema,
  playlistId: SpotifyPlaylistUriSchema,
  playlistName: z.string(),
  progress: z.number().int().min(0).max(100),
  state: RunStateSchema,
  step: z.string()
});

export type ActivityRun = z.infer<typeof ActivityRunSchema>;
