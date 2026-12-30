import { z } from 'zod';

export const SpotifyTokenResponseSchema = z.object({
  access_token: z.string().min(1),
  expires_in: z.number().int().positive(),
  refresh_token: z.string().min(1).optional(),
  scope: z.string().optional(),
  token_type: z.string().default('Bearer')
});

export type SpotifyTokenResponse = z.infer<typeof SpotifyTokenResponseSchema>;

export const SpotifyImageSchema = z.object({
  height: z.number().nullable().optional(),
  url: z.url(),
  width: z.number().nullable().optional()
});

export const SpotifyMeSchema = z.object({
  display_name: z.string().nullable().default(null),
  email: z.email().nullable().optional(),
  id: z.string().min(1),
  images: z.array(SpotifyImageSchema).optional().default([]),
  product: z.string().optional().default('free')
});

export type SpotifyMe = z.infer<typeof SpotifyMeSchema>;

export const SpotifyTrackObjectSchema = z.object({
  album: z
    .object({
      images: z.array(SpotifyImageSchema).optional().default([]),
      name: z.string().default('')
    })
    .optional(),
  artists: z
    .array(
      z.object({
        name: z.string()
      })
    )
    .optional()
    .default([]),
  duration_ms: z.number().int().nonnegative().optional().default(0),
  explicit: z.boolean().optional().default(false),
  is_local: z.boolean().optional().default(false),
  name: z.string().min(1),
  popularity: z.number().int().min(0).max(100).optional().default(0),
  type: z.string().optional().default('track'),
  uri: z.string().min(1)
});

export type SpotifyTrackObject = z.infer<typeof SpotifyTrackObjectSchema>;

export const SpotifyPlaylistItemRowSchema = z.object({
  added_at: z.string().nullable().optional(),
  is_local: z.boolean().optional().default(false),
  item: SpotifyTrackObjectSchema.nullable().optional(),
  track: SpotifyTrackObjectSchema.nullable().optional()
});

export const SpotifyPlaylistItemsPageSchema = z.object({
  items: z.array(SpotifyPlaylistItemRowSchema.nullable()),
  limit: z.number().int().nonnegative(),
  next: z.string().nullable().optional(),
  offset: z.number().int().nonnegative(),
  total: z.number().int().nonnegative()
});

export const SpotifyPlaylistDetailsSchema = z.object({
  description: z.string().nullable().optional(),
  followers: z
    .object({
      total: z.number().int().nonnegative()
    })
    .optional(),
  id: z.string().min(1),
  images: z.array(SpotifyImageSchema).nullable().optional(),
  items: z
    .object({
      total: z.number().int().nonnegative()
    })
    .optional(),
  name: z.string().min(1),
  owner: z
    .object({
      display_name: z.string().nullable().optional(),
      id: z.string().optional()
    })
    .optional(),
  tracks: z
    .object({
      total: z.number().int().nonnegative()
    })
    .optional(),
  uri: z.string().min(1)
});

export type SpotifyPlaylistDetails = z.infer<typeof SpotifyPlaylistDetailsSchema>;

export const SpotifyUserPlaylistsPageSchema = z.object({
  items: z.array(SpotifyPlaylistDetailsSchema.nullable()),
  limit: z.number().int().nonnegative(),
  next: z.string().nullable().optional(),
  offset: z.number().int().nonnegative(),
  total: z.number().int().nonnegative()
});

export const SpotifyArtistObjectSchema = z.object({
  id: z.string().min(1),
  images: z.array(SpotifyImageSchema).optional().default([]),
  name: z.string().min(1),
  popularity: z.number().int().min(0).max(100).optional().default(0),
  uri: z.string().min(1)
});

export const SpotifySearchResponseRawSchema = z.object({
  artists: z
    .object({
      items: z.array(SpotifyArtistObjectSchema.nullable())
    })
    .optional(),
  playlists: z
    .object({
      items: z.array(SpotifyPlaylistDetailsSchema.nullable())
    })
    .optional(),
  tracks: z
    .object({
      items: z.array(SpotifyTrackObjectSchema.nullable())
    })
    .optional()
});

export const SpotifySnapshotResponseSchema = z.object({
  snapshot_id: z.string().min(1)
});
