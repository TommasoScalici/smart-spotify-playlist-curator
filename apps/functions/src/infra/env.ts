import { z } from 'zod';

const EnvSchema = z.object({
  ALLOWED_SPOTIFY_IDS: z.string().min(1, 'ALLOWED_SPOTIFY_IDS is required'),
  GOOGLE_AI_API_KEY: z.string().optional(),
  SPOTIFY_CLIENT_ID: z.string().min(1, 'SPOTIFY_CLIENT_ID is required'),
  SPOTIFY_CLIENT_SECRET: z.string().optional()
});

export type BackendEnv = z.infer<typeof EnvSchema>;

let cachedEnv: BackendEnv | undefined;

export function getAllowedSpotifyIds(): Set<string> {
  const raw = getEnv().ALLOWED_SPOTIFY_IDS;
  return new Set(
    raw
      .split(',')
      .map((id) => id.trim().toLowerCase())
      .filter(Boolean)
  );
}

export function getEnv(): BackendEnv {
  if (cachedEnv) return cachedEnv;

  const parsed = EnvSchema.safeParse(process.env);
  if (!parsed.success) {
    const details = parsed.error.issues
      .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
      .join('; ');
    throw new Error(`Backend environment validation failed: ${details}`);
  }

  cachedEnv = parsed.data;
  return cachedEnv;
}

export function resetEnvCacheForTests(): void {
  cachedEnv = undefined;
}
