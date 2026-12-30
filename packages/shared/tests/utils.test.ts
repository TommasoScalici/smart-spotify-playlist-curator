import { describe, expect, it } from 'vitest';

import {
  buildCurationPrompt,
  extractSpotifyId,
  getPlaylistDocId,
  getTrackDocId,
  normalizeSpotifyUri,
  toSpotifyOpenUrl
} from '../src/index.js';

describe('Shared Utils', () => {
  describe('Spotify URI helpers', () => {
    it('normalizes scheme and type while preserving case-sensitive ID', () => {
      expect(normalizeSpotifyUri('  Spotify:Track:AbC123xYz  ')).toBe('spotify:track:AbC123xYz');
      expect(extractSpotifyId('spotify:playlist:37i9dQZF1DXcBWIGoYBM5M')).toBe(
        '37i9dQZF1DXcBWIGoYBM5M'
      );
      expect(getPlaylistDocId('Spotify:Playlist:AbC123')).toBe('spotify_playlist_AbC123');
      expect(getTrackDocId('Spotify:Track:XyZ987')).toBe('spotify_track_XyZ987');
    });

    it('builds valid open.spotify.com URLs and rejects invalid URIs', () => {
      expect(toSpotifyOpenUrl('spotify:track:4uLU6hMCjMI75M1A2tKUQC')).toBe(
        'https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC'
      );
      expect(toSpotifyOpenUrl('invalid-uri')).toBeNull();
    });
  });

  describe('buildCurationPrompt', () => {
    it('includes vibe prompt, reference artists, and instrumental/clean constraints', () => {
      const prompt = buildCurationPrompt({
        allowExplicit: false,
        isInstrumentalOnly: true,
        playlistName: 'Instrumental Prog',
        referenceArtists: [{ name: 'Plini' }, { name: 'Animals As Leaders' }],
        spotifyDescription: 'Modern djent and math rock',
        vibePrompt: 'Focus on odd time signatures and clean ambient interludes.'
      });

      expect(prompt).toContain('Instrumental Prog');
      expect(prompt).toContain('odd time signatures');
      expect(prompt).toContain('Modern djent and math rock');
      expect(prompt).toContain('Plini, Animals As Leaders');
      expect(prompt).toContain('100% instrumental tracks');
      expect(prompt).toContain('non-explicit');
    });

    it('omits optional constraints when disabled/empty', () => {
      const prompt = buildCurationPrompt({
        allowExplicit: true,
        isInstrumentalOnly: false,
        playlistName: 'Heavy Riffs'
      });

      expect(prompt).toBe('Curate tracks for the Spotify playlist "Heavy Riffs".');
    });
  });
});
