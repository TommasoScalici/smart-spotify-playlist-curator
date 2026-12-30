export interface PromptContext {
  allowExplicit: boolean;
  isInstrumentalOnly: boolean;
  playlistName: string;
  referenceArtists?: ReadonlyArray<{ name: string }>;
  spotifyDescription?: string;
  vibePrompt?: string;
}

/**
 * Single source of truth for building the AI curation prompt (used by both UI preview and backend).
 */
export function buildCurationPrompt(ctx: PromptContext): string {
  const lines: string[] = [`Curate tracks for the Spotify playlist "${ctx.playlistName.trim()}".`];

  const vibe = ctx.vibePrompt?.trim();
  if (vibe) {
    lines.push('', `Curator Brief & Vibe:\n${vibe}`);
  }

  const description = ctx.spotifyDescription?.trim();
  if (description) {
    lines.push('', `Spotify Playlist Context:\n${description}`);
  }

  if (ctx.referenceArtists && ctx.referenceArtists.length > 0) {
    const names = ctx.referenceArtists.map((artist) => artist.name.trim()).filter(Boolean);
    if (names.length > 0) {
      lines.push('', `Sonic Reference Artists:\n${names.join(', ')}`);
    }
  }

  if (ctx.isInstrumentalOnly) {
    lines.push(
      '',
      'Constraint — Instrumental Only: Strictly suggest 100% instrumental tracks with zero vocals, singing, or rap.'
    );
  }

  if (!ctx.allowExplicit) {
    lines.push(
      '',
      'Constraint — Clean Content Only: Exclude explicit tracks; suggest only clean / non-explicit tracks.'
    );
  }

  return lines.join('\n');
}
