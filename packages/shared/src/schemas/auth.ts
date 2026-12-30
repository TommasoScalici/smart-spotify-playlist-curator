import { z } from 'zod';

export const SpotifyUserProfileSchema = z.object({
  avatarUrl: z.url().nullable(),
  displayName: z.string().nullable(),
  email: z.email().nullable().optional(),
  lastLoginAt: z.iso.datetime(),
  product: z.string().default('free'),
  spotifyId: z.string().min(1)
});

export type SpotifyUserProfile = z.infer<typeof SpotifyUserProfileSchema>;

export const AuthenticateWithSpotifyRequestSchema = z.object({
  code: z.string().min(1, 'Authorization code is required'),
  codeVerifier: z
    .string()
    .min(43, 'PKCE code verifier too short')
    .max(128, 'PKCE code verifier too long'),
  redirectUri: z.url('Valid redirect URI is required')
});

export type AuthenticateWithSpotifyRequest = z.infer<typeof AuthenticateWithSpotifyRequestSchema>;

export const AuthenticateWithSpotifyResponseSchema = z.object({
  customToken: z.string().min(1),
  profile: SpotifyUserProfileSchema,
  uid: z.string().startsWith('spotify_')
});

export type AuthenticateWithSpotifyResponse = z.infer<typeof AuthenticateWithSpotifyResponseSchema>;
