import { GoogleGenAI } from '@google/genai';
import {
  AiModel,
  buildCurationPrompt,
  DEFAULT_AI_MODEL,
  PlaylistConfig
} from '@smart-spotify-curator/shared';
import * as logger from 'firebase-functions/logger';
import { z } from 'zod';

import { getEnv } from '../infra/env.js';

export interface AiTrackSuggestion {
  artist: string;
  reasoning: string;
  track: string;
}

export interface InteractionsClientLike {
  create: (params: Record<string, unknown>) => Promise<{ output_text?: null | string }>;
}

const TrackSuggestionItemSchema = z.object({
  artist: z.string().min(1),
  reasoning: z.string().min(1),
  track: z.string().min(1)
});

const TrackSuggestionsResponseSchema = z.object({
  suggestions: z.array(TrackSuggestionItemSchema)
});

const ArtistSuggestionsResponseSchema = z.object({
  artists: z.array(z.string().min(1))
});

const BANNED_TERMS = [
  'Live',
  'Remix',
  'Radio Edit',
  'Single Version',
  'Remaster',
  'Karaoke',
  'Tribute',
  'Commentary'
];

export class GeminiCuratorService {
  private readonly interactionsApi: InteractionsClientLike;

  constructor(interactionsApi?: InteractionsClientLike) {
    if (interactionsApi) {
      this.interactionsApi = interactionsApi;
      return;
    }

    const { GOOGLE_AI_API_KEY } = getEnv();
    if (!GOOGLE_AI_API_KEY) {
      throw new Error('GOOGLE_AI_API_KEY is not configured.');
    }

    const client = new GoogleGenAI({ apiKey: GOOGLE_AI_API_KEY });
    this.interactionsApi = client.interactions as unknown as InteractionsClientLike;
  }

  public async generateTrackSuggestions(params: {
    config: PlaylistConfig;
    count: number;
    excludedSignatures: readonly string[];
  }): Promise<AiTrackSuggestion[]> {
    const { config, count, excludedSignatures } = params;
    const basePrompt = buildCurationPrompt({
      allowExplicit: config.curationRules.allowExplicit,
      isInstrumentalOnly: config.aiGeneration.isInstrumentalOnly,
      playlistName: config.name,
      referenceArtists: config.settings.referenceArtists,
      spotifyDescription: config.settings.spotifyDescription,
      vibePrompt: config.settings.vibePrompt
    });

    const boundedExclusions = excludedSignatures.slice(0, 120);
    const inputParts = [
      `Task: Suggest exactly ${count} real tracks on Spotify for this playlist.`,
      basePrompt
    ];

    if (boundedExclusions.length > 0) {
      inputParts.push(
        `Exclusions (do NOT suggest any of these tracks):\n${JSON.stringify(boundedExclusions)}`
      );
    }

    inputParts.push(
      'For each track, provide a concise musical reasoning explaining genre/subgenre fit and vocal/instrumental status.'
    );

    const text = await this.executeWithFallback(config.aiGeneration.model, {
      generation_config: { thinking_level: 'low' },
      input: inputParts.join('\n\n'),
      response_format: [
        {
          mime_type: 'application/json',
          schema: z.toJSONSchema(TrackSuggestionsResponseSchema),
          type: 'text'
        }
      ],
      store: false,
      system_instruction: buildSystemInstruction(
        config.aiGeneration.isInstrumentalOnly,
        config.curationRules.allowExplicit
      )
    });

    const parsed = TrackSuggestionsResponseSchema.parse(JSON.parse(text));
    return parsed.suggestions.slice(0, count);
  }

  public async suggestReferenceArtists(params: {
    count: number;
    description?: string;
    excludedArtists?: readonly string[];
    model: AiModel;
    playlistArtists?: readonly string[];
    playlistName: string;
    vibePrompt?: string;
  }): Promise<string[]> {
    const {
      count,
      description,
      excludedArtists = [],
      model,
      playlistArtists = [],
      playlistName,
      vibePrompt
    } = params;

    const lines = [
      `Suggest exactly ${count} real, active artists on Spotify that define or complement the sonic profile for the playlist "${playlistName}".`
    ];
    if (vibePrompt?.trim()) {
      lines.push(`Curator Vibe Brief: ${vibePrompt.trim()}`);
    }
    if (description?.trim()) {
      lines.push(`Playlist Description: ${description.trim()}`);
    }
    if (excludedArtists.length > 0) {
      lines.push(
        `Existing Reference Artists (use these as positive sonic anchors — suggest artists in this same style, and do NOT repeat any of these): ${JSON.stringify(excludedArtists)}`
      );
    }
    if (playlistArtists.length > 0) {
      lines.push(
        `Current Artists in Playlist (sonic DNA seed — you may suggest both new artists in this style and standout artists from this playlist not already in Existing Reference Artists): ${JSON.stringify(playlistArtists)}`
      );
    }

    const text = await this.executeWithFallback(model, {
      generation_config: { thinking_level: 'low' },
      input: lines.join('\n\n'),
      response_format: [
        {
          mime_type: 'application/json',
          schema: z.toJSONSchema(ArtistSuggestionsResponseSchema),
          type: 'text'
        }
      ],
      store: false,
      system_instruction:
        'You are an expert music curator. Suggest only authentic, real artists available on Spotify, using exact artist names.'
    });

    const parsed = ArtistSuggestionsResponseSchema.parse(JSON.parse(text));
    return Array.from(new Set(parsed.artists.map((a) => a.trim()).filter(Boolean))).slice(0, count);
  }

  private async executeWithFallback(
    preferredModel: AiModel,
    params: Record<string, unknown>
  ): Promise<string> {
    try {
      const response = await this.interactionsApi.create({
        ...params,
        model: preferredModel
      });
      return response.output_text ?? '';
    } catch (error) {
      if (preferredModel !== DEFAULT_AI_MODEL) {
        logger.warn(
          `AI request failed on ${preferredModel}; falling back to ${DEFAULT_AI_MODEL}.`,
          { error: error instanceof Error ? error.message : String(error) }
        );
        const fallback = await this.interactionsApi.create({
          ...params,
          model: DEFAULT_AI_MODEL
        });
        return fallback.output_text ?? '';
      }
      throw error;
    }
  }
}

function buildSystemInstruction(isInstrumentalOnly: boolean, allowExplicit: boolean): string {
  const rules = [
    'You are an elite music curator with authoritative knowledge of Spotify catalog metadata, genres, and subgenres.',
    '1. Strict genre & vibe fidelity: Every suggestion MUST authentically belong to the requested subgenre and mood.',
    isInstrumentalOnly
      ? '2. 100% INSTRUMENTAL ONLY: Zero vocals, singing, rap verses, or spoken word.'
      : '2. Vocal style must match the target genre norms.',
    allowExplicit
      ? '3. Explicit lyrics are permitted when appropriate for the genre.'
      : '3. CLEAN CONTENT ONLY: Do NOT suggest explicit tracks.',
    `4. Negative constraints: Never suggest titles containing ${BANNED_TERMS.join(', ')}, or tracks under 60 seconds.`
  ];
  return rules.join('\n');
}
