/**
 * Extracts the bare Spotify ID from a URI (or returns the trimmed input if already an ID).
 */
export function extractSpotifyId(uri: string): string {
  const trimmed = uri.trim();
  if (!trimmed) return '';
  const parts = trimmed.split(':');
  return parts.length >= 3 ? parts[parts.length - 1] : trimmed;
}

/**
 * Generates a deterministic Firestore document ID from a Spotify playlist URI.
 */
export function getPlaylistDocId(spotifyUri: string): string {
  if (!spotifyUri) return '';
  return normalizeSpotifyUri(spotifyUri).replace(/:/g, '_');
}

/**
 * Generates a deterministic Firestore document ID from a Spotify track URI.
 */
export function getTrackDocId(spotifyUri: string): string {
  if (!spotifyUri) return '';
  return normalizeSpotifyUri(spotifyUri).replace(/:/g, '_');
}

/**
 * Normalizes a Spotify URI by lowercasing the scheme and resource type
 * while preserving the case-sensitive Spotify ID.
 */
export function normalizeSpotifyUri(uri: string): string {
  const trimmed = uri.trim();
  if (!trimmed) return '';
  const parts = trimmed.split(':');
  if (parts.length < 3) return trimmed;

  const scheme = parts[0].toLowerCase();
  const type = parts[1].toLowerCase();
  const id = parts.slice(2).join(':');

  return `${scheme}:${type}:${id}`;
}

/**
 * Converts a Spotify URI (`spotify:track|playlist|artist:<id>`) into an `open.spotify.com` URL.
 */
export function toSpotifyOpenUrl(uri: string): null | string {
  const normalized = normalizeSpotifyUri(uri);
  const match = /^spotify:(track|playlist|artist):([A-Za-z0-9]+)$/.exec(normalized);
  if (!match) return null;
  return `https://open.spotify.com/${match[1]}/${match[2]}`;
}
