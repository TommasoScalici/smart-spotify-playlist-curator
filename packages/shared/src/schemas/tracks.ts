import { z } from 'zod';

export const SpotifyTrackUriSchema = z
  .string()
  .regex(/^spotify:track:[A-Za-z0-9]+$/, 'Must be a valid Spotify Track URI');

export const SpotifyPlaylistUriSchema = z
  .string()
  .regex(/^spotify:playlist:[A-Za-z0-9]+$/, 'Must be a valid Spotify Playlist URI');

export const SpotifyArtistUriSchema = z
  .string()
  .regex(/^spotify:artist:[A-Za-z0-9]+$/, 'Must be a valid Spotify Artist URI');

export const SearchTypeSchema = z.enum(['track', 'playlist', 'artist']);
export type SearchType = z.infer<typeof SearchTypeSchema>;

export const SearchResultSchema = z.object({
  artist: z.string().optional(),
  description: z.string().optional(),
  durationMs: z.number().int().nonnegative().optional(),
  explicit: z.boolean().optional(),
  imageUrl: z.url().optional(),
  name: z.string().min(1),
  owner: z.string().optional(),
  ownerId: z.string().optional(),
  popularity: z.number().int().min(0).max(100).optional(),
  type: SearchTypeSchema,
  uri: z.string().min(1)
});

export type SearchResult = z.infer<typeof SearchResultSchema>;

export const TrackItemSchema = z.object({
  addedAt: z.iso.datetime(),
  album: z.string().default(''),
  artist: z.string().min(1),
  artists: z.array(z.string()).default([]),
  durationMs: z.number().int().nonnegative().default(0),
  explicit: z.boolean().default(false),
  imageUrl: z.url().optional(),
  isEpisode: z.boolean().default(false),
  isLocal: z.boolean().default(false),
  name: z.string().min(1),
  popularity: z.number().int().min(0).max(100).default(0),
  uri: z.string().min(1)
});

export type TrackItem = z.infer<typeof TrackItemSchema>;

export const PositionRangeSchema = z
  .object({
    max: z.number().int().min(1),
    min: z.number().int().min(1)
  })
  .refine((data) => data.min <= data.max, {
    message: 'Min position must be <= max position',
    path: ['min']
  });

export type PositionRange = z.infer<typeof PositionRangeSchema>;

export const MandatoryTrackSchema = z.object({
  artist: z.string().optional(),
  imageUrl: z.url().optional(),
  name: z.string().optional(),
  note: z.string().max(200).optional(),
  positionRange: PositionRangeSchema.default({ max: 1, min: 1 }),
  uri: SpotifyTrackUriSchema
});

export type MandatoryTrack = z.infer<typeof MandatoryTrackSchema>;

export const RemovalReasonSchema = z.enum([
  'duplicate',
  'expired',
  'artist_limit',
  'size_limit',
  'unsupported_format',
  'other'
]);

export type RemovalReason = z.infer<typeof RemovalReasonSchema>;

export const AdditionReasonSchema = z.enum(['ai_suggestion', 'vip_readd']);
export type AdditionReason = z.infer<typeof AdditionReasonSchema>;

export const RemovedTrackDiffSchema = z.object({
  artist: z.string(),
  imageUrl: z.url().optional(),
  name: z.string(),
  reason: RemovalReasonSchema,
  uri: z.string()
});

export type RemovedTrackDiff = z.infer<typeof RemovedTrackDiffSchema>;

export const AddedTrackDiffSchema = z.object({
  artist: z.string(),
  decisionConfidence: z.number().min(0).max(1).optional(),
  imageUrl: z.url().optional(),
  name: z.string(),
  reason: AdditionReasonSchema,
  reasoning: z.string().optional(),
  uri: z.string()
});

export type AddedTrackDiff = z.infer<typeof AddedTrackDiffSchema>;

export const KeptMandatoryTrackSchema = z.object({
  artist: z.string(),
  imageUrl: z.url().optional(),
  name: z.string(),
  uri: z.string()
});

export type KeptMandatoryTrack = z.infer<typeof KeptMandatoryTrackSchema>;
