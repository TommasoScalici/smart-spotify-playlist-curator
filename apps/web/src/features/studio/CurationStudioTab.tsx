import {
  buildCurationPrompt,
  DEEP_AI_MODEL,
  DEFAULT_AI_MODEL,
  MAX_PLAYLIST_TRACKS_TARGET,
  normalizeSpotifyUri,
  type PlaylistConfig,
  PlaylistConfigSchema,
  type SearchResult,
  SIZE_LIMIT_STRATEGIES,
  type SizeLimitStrategy
} from '@smart-spotify-curator/shared';
import {
  AlertTriangle,
  Crown,
  Eye,
  Loader2,
  Plus,
  RotateCcw,
  Save,
  Sparkles,
  Trash2,
  Wand2
} from 'lucide-react';
import * as React from 'react';
import {
  Controller,
  type FieldErrors,
  type Resolver,
  useFieldArray,
  useForm,
  useWatch
} from 'react-hook-form';
import { toast } from 'sonner';

import { Badge } from '@/design/ui/badge';
import { Button } from '@/design/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/design/ui/card';
import { Input } from '@/design/ui/input';
import { Label } from '@/design/ui/label';
import { Switch } from '@/design/ui/switch';
import { Textarea } from '@/design/ui/textarea';
import { BlacklistManager } from '@/features/studio/BlacklistManager';
import {
  useSuggestArtistsMutation,
  useUpdatePlaylistMutation
} from '@/features/studio/hooks/use-studio';
import { SpotifySearchPopover } from '@/features/studio/SpotifySearchPopover';
import { cn, decodeHtmlEntities } from '@/lib/utils';

interface CurationStudioTabProps {
  playlist: PlaylistConfig;
}

const SIZE_STRATEGY_LABELS: Readonly<Record<SizeLimitStrategy, string>> = {
  drop_least_popular: 'Drop Least Popular',
  drop_most_popular: 'Drop Most Popular',
  drop_newest: 'Drop Newest',
  drop_oldest: 'Drop Oldest',
  drop_random: 'Drop Random'
};

function setNestedError(
  root: Record<string, unknown>,
  path: readonly (number | string)[],
  message: string
): void {
  if (path.length === 0) return;
  let current = root;
  for (let i = 0; i < path.length - 1; i += 1) {
    const key = String(path[i]);
    if (!current[key] || typeof current[key] !== 'object') {
      current[key] = {};
    }
    current = current[key] as Record<string, unknown>;
  }
  const leaf = String(path[path.length - 1]);
  current[leaf] = { message, type: 'validation' };
}

const playlistConfigResolver: Resolver<PlaylistConfig> = async (values) => {
  const result = PlaylistConfigSchema.safeParse(values);
  if (result.success) {
    return { errors: {}, values: result.data };
  }
  const errors: Record<string, unknown> = {};
  for (const issue of result.error.issues) {
    const path = issue.path.filter(
      (segment): segment is number | string =>
        typeof segment === 'string' || typeof segment === 'number'
    );
    setNestedError(errors, path, issue.message);
  }
  return { errors: errors as FieldErrors<PlaylistConfig>, values: {} };
};

export function CurationStudioTab({ playlist }: CurationStudioTabProps) {
  const updateMutation = useUpdatePlaylistMutation();
  const suggestMutation = useSuggestArtistsMutation();
  const [showPromptPreview, setShowPromptPreview] = React.useState(false);
  const [suggestedArtists, setSuggestedArtists] = React.useState<SearchResult[]>([]);

  const {
    control,
    formState: { errors, isDirty },
    handleSubmit,
    register,
    reset
  } = useForm<PlaylistConfig>({
    defaultValues: playlist,
    mode: 'onChange',
    resolver: playlistConfigResolver
  });

  const referenceArtistsField = useFieldArray({
    control,
    name: 'settings.referenceArtists'
  });

  const mandatoryTracksField = useFieldArray({
    control,
    name: 'mandatoryTracks'
  });

  const watched = useWatch({ control });

  const livePromptPreview = React.useMemo(
    () =>
      buildCurationPrompt({
        allowExplicit: watched.curationRules?.allowExplicit ?? playlist.curationRules.allowExplicit,
        isInstrumentalOnly:
          watched.aiGeneration?.isInstrumentalOnly ?? playlist.aiGeneration.isInstrumentalOnly,
        playlistName: watched.name ?? playlist.name,
        referenceArtists: (
          watched.settings?.referenceArtists ?? playlist.settings.referenceArtists
        ).flatMap((artist) => (artist.name ? [{ name: artist.name }] : [])),
        spotifyDescription:
          watched.settings?.spotifyDescription ?? playlist.settings.spotifyDescription,
        vibePrompt: watched.settings?.vibePrompt ?? playlist.settings.vibePrompt
      }),
    [playlist, watched]
  );

  const referenceArtistUris = React.useMemo(
    () =>
      new Set(
        (watched.settings?.referenceArtists ?? []).flatMap((artist) =>
          artist.uri ? [normalizeSpotifyUri(artist.uri)] : []
        )
      ),
    [watched.settings?.referenceArtists]
  );

  const vipTrackUris = React.useMemo(
    () =>
      new Set(
        (watched.mandatoryTracks ?? []).flatMap((track) =>
          track.uri ? [normalizeSpotifyUri(track.uri)] : []
        )
      ),
    [watched.mandatoryTracks]
  );

  const handleSave = async (data: PlaylistConfig) => {
    const saved = await updateMutation.mutateAsync(data);
    reset(saved);
  };

  const handleInvalid = () => {
    toast.error('Please fix the highlighted validation errors before saving.');
  };

  const handleAddReferenceArtist = (artist: SearchResult) => {
    const normalized = normalizeSpotifyUri(artist.uri);
    if (referenceArtistUris.has(normalized)) return;
    referenceArtistsField.append({
      ...artist,
      type: 'artist',
      uri: normalized
    });
    setSuggestedArtists((prev) =>
      prev.filter((item) => normalizeSpotifyUri(item.uri) !== normalized)
    );
  };

  const handlePinVipTrack = (track: SearchResult) => {
    const normalized = normalizeSpotifyUri(track.uri);
    if (vipTrackUris.has(normalized)) return;
    mandatoryTracksField.append({
      artist: track.artist,
      imageUrl: track.imageUrl,
      name: track.name,
      positionRange: { max: 1, min: 1 },
      uri: normalized
    });
  };

  const handleSuggestArtists = async () => {
    const currentArtists = (watched.settings?.referenceArtists ?? []).flatMap((a) =>
      a.name ? [a.name] : []
    );
    const res = await suggestMutation.mutateAsync({
      count: 5,
      description: watched.settings?.spotifyDescription,
      excludedArtists: currentArtists,
      model: watched.aiGeneration?.model ?? DEFAULT_AI_MODEL,
      playlistId: playlist.id,
      playlistName: watched.name ?? playlist.name,
      vibePrompt: watched.settings?.vibePrompt
    });
    setSuggestedArtists(
      res.artists.filter((artist) => !referenceArtistUris.has(normalizeSpotifyUri(artist.uri)))
    );
  };

  const aiEnabled = watched.aiGeneration?.enabled ?? true;
  const currentModel = watched.aiGeneration?.model ?? DEFAULT_AI_MODEL;
  const currentReorderMode = watched.curationRules?.reorderMode ?? 'smart_diff';
  const targetTotalTracks =
    watched.settings?.targetTotalTracks ?? playlist.settings.targetTotalTracks;

  return (
    <form className="space-y-6" onSubmit={handleSubmit(handleSave, handleInvalid)}>
      {/* Sticky Save Bar */}
      <Card className="border-border/90 bg-card/90 sticky top-3 z-20 backdrop-blur-xl">
        <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4">
          <div className="flex items-center gap-2.5">
            <span className="text-foreground text-sm font-semibold">Studio Configuration</span>
            {isDirty ? (
              <Badge variant="warning">Unsaved changes</Badge>
            ) : (
              <Badge variant="outline">Synced</Badge>
            )}
          </div>

          <div className="flex items-center gap-2">
            <Button
              disabled={!isDirty || updateMutation.isPending}
              onClick={() => reset(playlist)}
              size="sm"
              type="button"
              variant="outline"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset
            </Button>
            <Button disabled={!isDirty || updateMutation.isPending} size="sm" type="submit">
              {updateMutation.isPending ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Saving...
                </>
              ) : (
                <>
                  <Save className="h-3.5 w-3.5" />
                  Save Studio Settings
                </>
              )}
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* 1. AI Discovery & Vibe Brief */}
      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="flex items-center gap-2">
              <Sparkles className="text-primary h-4 w-4" />
              AI Discovery &amp; Vibe Brief
            </CardTitle>
            <CardDescription>
              Configure Gemini curation, Decision 2 verification, and sonic constraints.
            </CardDescription>
          </div>

          <div className="flex items-center gap-2.5">
            <Label htmlFor="ai-enabled">Enable AI</Label>
            <Controller
              control={control}
              name="aiGeneration.enabled"
              render={({ field }) => (
                <Switch checked={field.value} id="ai-enabled" onCheckedChange={field.onChange} />
              )}
            />
          </div>
        </CardHeader>

        <CardContent className="space-y-5">
          {/* Model Selector */}
          <Controller
            control={control}
            name="aiGeneration.model"
            render={({ field }) => (
              <div className="grid gap-3 sm:grid-cols-2">
                <button
                  className={cn(
                    'cursor-pointer rounded-xl border p-3.5 text-left transition-colors',
                    field.value === DEFAULT_AI_MODEL
                      ? 'border-primary bg-primary/10'
                      : 'border-border bg-surface hover:bg-accent/60'
                  )}
                  disabled={!aiEnabled}
                  onClick={() => field.onChange(DEFAULT_AI_MODEL)}
                  type="button"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-foreground text-sm font-semibold">Gemini Helium</span>
                    <Badge variant={field.value === DEFAULT_AI_MODEL ? 'default' : 'outline'}>
                      Default
                    </Badge>
                  </div>
                  <p className="text-muted-foreground mt-1 text-xs">
                    Fast, crisp curation balanced for everyday playlist refreshes.
                  </p>
                </button>

                <button
                  className={cn(
                    'cursor-pointer rounded-xl border p-3.5 text-left transition-colors',
                    field.value === DEEP_AI_MODEL
                      ? 'border-primary bg-primary/10'
                      : 'border-border bg-surface hover:bg-accent/60'
                  )}
                  disabled={!aiEnabled}
                  onClick={() => field.onChange(DEEP_AI_MODEL)}
                  type="button"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-foreground text-sm font-semibold">Gemini 4 Neon</span>
                    <Badge variant={field.value === DEEP_AI_MODEL ? 'default' : 'outline'}>
                      Deep Discovery
                    </Badge>
                  </div>
                  <p className="text-muted-foreground mt-1 text-xs">
                    Deeper niche exploration with automatic fallback to Helium.
                  </p>
                </button>
              </div>
            )}
          />

          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="ai-tracks-count">AI Tracks to Add</Label>
              <Input
                disabled={!aiEnabled}
                id="ai-tracks-count"
                max={50}
                min={0}
                type="number"
                {...register('aiGeneration.tracksToAdd', { valueAsNumber: true })}
              />
            </div>

            <div className="border-border bg-surface flex items-center justify-between rounded-lg border px-3.5 py-2.5">
              <div>
                <Label htmlFor="instrumental-only">Instrumental Only</Label>
                <p className="text-muted-foreground text-[11px]">Zero vocals or rap</p>
              </div>
              <Controller
                control={control}
                name="aiGeneration.isInstrumentalOnly"
                render={({ field }) => (
                  <Switch
                    checked={field.value}
                    disabled={!aiEnabled}
                    id="instrumental-only"
                    onCheckedChange={field.onChange}
                  />
                )}
              />
            </div>

            <div className="border-border bg-surface flex items-center justify-between rounded-lg border px-3.5 py-2.5">
              <div>
                <Label htmlFor="decision-verifier">Decision 2 Verifier</Label>
                <p className="text-muted-foreground text-[11px]">v1beta borderline filter</p>
              </div>
              <Controller
                control={control}
                name="aiGeneration.enableDecisionVerification"
                render={({ field }) => (
                  <Switch
                    checked={field.value}
                    disabled={!aiEnabled}
                    id="decision-verifier"
                    onCheckedChange={field.onChange}
                  />
                )}
              />
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label htmlFor="vibe-prompt">Custom Vibe Prompt</Label>
              <Button
                onClick={() => setShowPromptPreview((prev) => !prev)}
                size="sm"
                type="button"
                variant="ghost"
              >
                <Eye className="h-3.5 w-3.5" />
                {showPromptPreview ? 'Hide Prompt Preview' : 'Live Prompt Preview'}
              </Button>
            </div>
            <Textarea
              id="vibe-prompt"
              maxLength={2000}
              placeholder="Describe the sonic texture, tempo, subgenres, mood, and artists to lean toward or avoid..."
              rows={3}
              {...register('settings.vibePrompt')}
            />
            {showPromptPreview && (
              <pre className="border-border bg-surface text-muted-foreground max-w-full overflow-x-auto rounded-lg border p-3 font-mono text-xs break-words whitespace-pre-wrap">
                {livePromptPreview}
              </pre>
            )}
          </div>
        </CardContent>
      </Card>

      {/* 2. Reference Artists */}
      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle>Sonic Reference Artists</CardTitle>
            <CardDescription>
              Anchor AI suggestions around up to 20 artists ({currentModel}).
            </CardDescription>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              disabled={suggestMutation.isPending}
              onClick={() => void handleSuggestArtists()}
              size="sm"
              type="button"
              variant="subtle"
            >
              {suggestMutation.isPending ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Thinking...
                </>
              ) : (
                <>
                  <Wand2 className="h-3.5 w-3.5" />
                  Suggest with AI
                </>
              )}
            </Button>
            <SpotifySearchPopover
              buttonLabel="Add Artist"
              excludedUris={referenceArtistUris}
              onSelect={handleAddReferenceArtist}
              placeholder="Search Spotify artists..."
              type="artist"
            />
          </div>
        </CardHeader>

        <CardContent className="space-y-4">
          {referenceArtistsField.fields.length === 0 ? (
            <p className="border-border text-muted-foreground rounded-lg border border-dashed py-6 text-center text-xs">
              No reference artists configured yet.
            </p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {referenceArtistsField.fields.map((field, index) => (
                <div
                  className="border-border bg-surface inline-flex items-center gap-2 rounded-full border py-1 pr-1.5 pl-2 text-xs"
                  key={field.id}
                >
                  {field.imageUrl && (
                    <img
                      alt={field.name}
                      className="h-5 w-5 rounded-full object-cover"
                      src={field.imageUrl}
                    />
                  )}
                  <span className="text-foreground font-medium">
                    {decodeHtmlEntities(field.name)}
                  </span>
                  <button
                    aria-label={`Remove ${field.name}`}
                    className="text-muted-foreground hover:bg-accent hover:text-destructive cursor-pointer rounded-full p-0.5"
                    onClick={() => referenceArtistsField.remove(index)}
                    type="button"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              ))}
            </div>
          )}

          {suggestedArtists.length > 0 && (
            <div className="border-primary/30 bg-primary/5 space-y-2 rounded-lg border p-3">
              <p className="text-foreground text-xs font-medium">
                AI Artist Suggestions (click to add):
              </p>
              <div className="flex flex-wrap gap-1.5">
                {suggestedArtists.map((artist) => (
                  <Button
                    key={artist.uri}
                    onClick={() => handleAddReferenceArtist(artist)}
                    size="sm"
                    type="button"
                    variant="outline"
                  >
                    <Plus className="text-primary h-3 w-3" />
                    {decodeHtmlEntities(artist.name)}
                  </Button>
                ))}
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* 3. Rules & Reorder Engine */}
      <Card>
        <CardHeader>
          <CardTitle>Rules &amp; Reorder Engine</CardTitle>
          <CardDescription>
            Deterministic track hygiene limits and Spotify playlist write strategy.
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="space-y-1.5">
              <Label htmlFor="target-tracks">Target Total Tracks</Label>
              <Input
                id="target-tracks"
                max={MAX_PLAYLIST_TRACKS_TARGET}
                min={5}
                type="number"
                {...register('settings.targetTotalTracks', { valueAsNumber: true })}
              />
              {errors.settings?.targetTotalTracks?.message && (
                <p className="text-destructive text-xs">
                  {errors.settings.targetTotalTracks.message}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="max-age-days">Max Track Age (days)</Label>
              <Input
                id="max-age-days"
                max={3650}
                min={1}
                type="number"
                {...register('curationRules.maxTrackAgeDays', { valueAsNumber: true })}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="max-per-artist">Max Tracks / Artist</Label>
              <Input
                id="max-per-artist"
                max={20}
                min={1}
                type="number"
                {...register('curationRules.maxTracksPerArtist', { valueAsNumber: true })}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="size-strategy">Size Limit Strategy</Label>
              <select
                className="border-input bg-surface text-foreground focus-visible:ring-ring flex h-9 w-full rounded-md border px-3 py-1 text-sm focus-visible:ring-2 focus-visible:outline-none"
                id="size-strategy"
                {...register('curationRules.sizeLimitStrategy')}
              >
                {SIZE_LIMIT_STRATEGIES.map((strategy) => (
                  <option key={strategy} value={strategy}>
                    {SIZE_STRATEGY_LABELS[strategy]}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="border-border bg-surface flex items-center justify-between rounded-lg border px-3.5 py-2.5">
              <div>
                <Label htmlFor="remove-duplicates">Remove Duplicates</Label>
                <p className="text-muted-foreground text-[11px]">
                  URI &amp; normalized title check
                </p>
              </div>
              <Controller
                control={control}
                name="curationRules.removeDuplicates"
                render={({ field }) => (
                  <Switch
                    checked={field.value}
                    id="remove-duplicates"
                    onCheckedChange={field.onChange}
                  />
                )}
              />
            </div>

            <div className="border-border bg-surface flex items-center justify-between rounded-lg border px-3.5 py-2.5">
              <div>
                <Label htmlFor="allow-explicit">Allow Explicit Tracks</Label>
                <p className="text-muted-foreground text-[11px]">Disable for clean-only curation</p>
              </div>
              <Controller
                control={control}
                name="curationRules.allowExplicit"
                render={({ field }) => (
                  <Switch
                    checked={field.value}
                    id="allow-explicit"
                    onCheckedChange={field.onChange}
                  />
                )}
              />
            </div>
          </div>

          {/* Explicit Reorder Mode */}
          <div className="space-y-2.5">
            <Label>Reorder Mode</Label>
            <Controller
              control={control}
              name="curationRules.reorderMode"
              render={({ field }) => (
                <div className="grid gap-3 sm:grid-cols-2">
                  <button
                    className={cn(
                      'cursor-pointer rounded-xl border p-3.5 text-left transition-colors',
                      field.value === 'smart_diff'
                        ? 'border-primary bg-primary/10'
                        : 'border-border bg-surface hover:bg-accent/60'
                    )}
                    onClick={() => field.onChange('smart_diff')}
                    type="button"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-foreground text-sm font-semibold">
                        Smart Diff (LIS)
                      </span>
                      <Badge variant={field.value === 'smart_diff' ? 'default' : 'outline'}>
                        Default
                      </Badge>
                    </div>
                    <p className="text-muted-foreground mt-1 text-xs">
                      Minimal <code className="font-mono">PUT /items</code> moves. Preserves Spotify{' '}
                      <code className="font-mono">added_at</code> timestamps.
                    </p>
                  </button>

                  <button
                    className={cn(
                      'cursor-pointer rounded-xl border p-3.5 text-left transition-colors',
                      field.value === 'full_shuffle'
                        ? 'border-primary bg-primary/10'
                        : 'border-border bg-surface hover:bg-accent/60'
                    )}
                    onClick={() => field.onChange('full_shuffle')}
                    type="button"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-foreground text-sm font-semibold">Full Shuffle</span>
                      <Badge variant={field.value === 'full_shuffle' ? 'default' : 'outline'}>
                        Atomic Batch
                      </Badge>
                    </div>
                    <p className="text-muted-foreground mt-1 text-xs">
                      Rebuilds order in 100-item batches with anti-adjacency dispersion.
                    </p>
                  </button>
                </div>
              )}
            />

            {currentReorderMode === 'full_shuffle' && (
              <div
                className="border-warning/40 bg-warning/10 text-foreground flex items-start gap-2.5 rounded-lg border p-3 text-xs"
                role="note"
              >
                <AlertTriangle className="text-warning mt-0.5 h-4 w-4 shrink-0" />
                <span>
                  Full Shuffle replaces playlist items, resetting Spotify&apos;s{' '}
                  <code className="font-mono">added_at</code> timestamps. Track age expiration
                  remains accurate using Sonic Console&apos;s Firestore{' '}
                  <code className="font-mono">firstSeenAt</code> tracker.
                </span>
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      {/* 4. VIP Pinned Tracks */}
      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="flex items-center gap-2">
              <Crown className="text-primary h-4 w-4" />
              VIP Pinned Tracks
            </CardTitle>
            <CardDescription>
              Protected from expiration and pinned within your target position range.
            </CardDescription>
          </div>

          <SpotifySearchPopover
            buttonLabel="Pin VIP Track"
            excludedUris={vipTrackUris}
            onSelect={handlePinVipTrack}
            placeholder="Search track to pin..."
            type="track"
          />
        </CardHeader>

        <CardContent>
          {mandatoryTracksField.fields.length === 0 ? (
            <p className="border-border text-muted-foreground rounded-lg border border-dashed py-6 text-center text-xs">
              No VIP pinned tracks yet.
            </p>
          ) : (
            <div className="space-y-2.5">
              {mandatoryTracksField.fields.map((field, index) => (
                <div
                  className="border-border bg-surface/60 flex flex-col gap-3 rounded-lg border p-3 sm:flex-row sm:items-center"
                  key={field.id}
                >
                  <div className="flex min-w-0 flex-1 items-center gap-3">
                    {field.imageUrl && (
                      <img
                        alt={field.name ?? 'VIP Track'}
                        className="h-10 w-10 shrink-0 rounded object-cover"
                        src={field.imageUrl}
                      />
                    )}
                    <div className="min-w-0">
                      <p className="text-foreground truncate text-sm font-medium">
                        {decodeHtmlEntities(field.name ?? field.uri)}
                      </p>
                      <p className="text-muted-foreground truncate text-xs">
                        {decodeHtmlEntities(field.artist ?? 'Spotify Track')}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <div className="flex items-center gap-1.5">
                      <Label className="text-xs" htmlFor={`vip-min-${index}`}>
                        Min
                      </Label>
                      <Input
                        className="h-8 w-16 font-mono text-xs tabular-nums"
                        id={`vip-min-${index}`}
                        max={targetTotalTracks}
                        min={1}
                        type="number"
                        {...register(`mandatoryTracks.${index}.positionRange.min`, {
                          valueAsNumber: true
                        })}
                      />
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Label className="text-xs" htmlFor={`vip-max-${index}`}>
                        Max
                      </Label>
                      <Input
                        className="h-8 w-16 font-mono text-xs tabular-nums"
                        id={`vip-max-${index}`}
                        max={targetTotalTracks}
                        min={1}
                        type="number"
                        {...register(`mandatoryTracks.${index}.positionRange.max`, {
                          valueAsNumber: true
                        })}
                      />
                    </div>
                    <Button
                      aria-label={`Unpin ${field.name ?? 'VIP track'}`}
                      onClick={() => mandatoryTracksField.remove(index)}
                      size="icon-sm"
                      type="button"
                      variant="ghost"
                    >
                      <Trash2 className="text-muted-foreground hover:text-destructive h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* 5. Blacklist & Cooldown */}
      <BlacklistManager playlistUri={playlist.id} />
    </form>
  );
}
