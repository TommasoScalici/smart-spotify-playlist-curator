export const SCHEMA_VERSION = '2.0.0' as const;

export const DEFAULT_AI_MODEL = 'gemini-helium' as const;
export const DEEP_AI_MODEL = 'gemini-4-neon' as const;
export const DECISION_AI_MODEL = 'gemini-decision-2' as const;

export const SUPPORTED_AI_MODELS = [DEFAULT_AI_MODEL, DEEP_AI_MODEL] as const;
export const REORDER_MODES = ['smart_diff', 'full_shuffle'] as const;
export const SIZE_LIMIT_STRATEGIES = [
  'drop_random',
  'drop_oldest',
  'drop_newest',
  'drop_most_popular',
  'drop_least_popular'
] as const;

export const SPOTIFY_SEARCH_MAX_LIMIT = 10 as const;
export const COOLDOWN_DAYS_DEFAULT = 90 as const;
export const PLAN_TTL_HOURS = 24 as const;
export const MAX_PLAYLIST_TRACKS_TARGET = 500 as const;
