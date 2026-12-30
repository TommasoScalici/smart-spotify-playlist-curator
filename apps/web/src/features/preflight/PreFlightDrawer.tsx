import {
  type ApplyCurationRequest,
  type CurationEstimate,
  type RemovalReason,
  toSpotifyOpenUrl
} from '@smart-spotify-curator/shared';
import {
  AlertTriangle,
  Ban,
  Check,
  Crown,
  ExternalLink,
  Loader2,
  MinusCircle,
  PlusCircle,
  ShieldCheck,
  Sparkles,
  XCircle
} from 'lucide-react';
import * as React from 'react';

import { Badge } from '@/design/ui/badge';
import { Button } from '@/design/ui/button';
import { ScrollArea } from '@/design/ui/scroll-area';
import { Separator } from '@/design/ui/separator';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/design/ui/sheet';
import { cn, decodeHtmlEntities, formatRelativeTime } from '@/lib/utils';

interface PreFlightDrawerProps {
  estimate: CurationEstimate | null;
  isApplying: boolean;
  onApply: (payload: ApplyCurationRequest) => Promise<void>;
  onOpenChange: (open: boolean) => void;
  open: boolean;
  playlistName: string;
}

type TrackDecision = 'ban' | 'exclude' | 'keep';

const REMOVAL_REASON_LABELS: Readonly<Record<RemovalReason, string>> = {
  artist_limit: 'Artist Cap',
  duplicate: 'Duplicate',
  expired: 'Expired',
  other: 'Removed',
  size_limit: 'Size Limit',
  unsupported_format: 'Unsupported'
};

interface PreFlightContentProps {
  estimate: CurationEstimate;
  isApplying: boolean;
  onApply: (payload: ApplyCurationRequest) => Promise<void>;
  onClose: () => void;
  playlistName: string;
}

export function PreFlightDrawer({
  estimate,
  isApplying,
  onApply,
  onOpenChange,
  open,
  playlistName
}: PreFlightDrawerProps) {
  return (
    <Sheet onOpenChange={onOpenChange} open={open}>
      <SheetContent className="w-full max-w-2xl p-0" side="right">
        {estimate ? (
          <PreFlightContent
            estimate={estimate}
            isApplying={isApplying}
            key={estimate.planId}
            onApply={onApply}
            onClose={() => onOpenChange(false)}
            playlistName={playlistName}
          />
        ) : (
          <div className="text-muted-foreground flex h-full items-center justify-center p-6 text-sm">
            No simulation plan loaded.
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}

function PreFlightContent({
  estimate,
  isApplying,
  onApply,
  onClose,
  playlistName
}: PreFlightContentProps) {
  const [decisions, setDecisions] = React.useState<Record<string, TrackDecision>>({});

  const setTrackDecision = (uri: string, decision: TrackDecision) => {
    setDecisions((prev) => ({
      ...prev,
      [uri]: decision
    }));
  };

  const excludedAiTrackUris = React.useMemo(
    () =>
      estimate.diff.added
        .filter((track) => track.reason === 'ai_suggestion' && decisions[track.uri] === 'exclude')
        .map((track) => track.uri),
    [decisions, estimate.diff.added]
  );

  const bannedAiTrackUris = React.useMemo(
    () =>
      estimate.diff.added
        .filter((track) => track.reason === 'ai_suggestion' && decisions[track.uri] === 'ban')
        .map((track) => track.uri),
    [decisions, estimate.diff.added]
  );

  const liveFinalCount = Math.max(
    0,
    estimate.diff.stats.final - excludedAiTrackUris.length - bannedAiTrackUris.length
  );

  const handleConfirm = async () => {
    await onApply({
      bannedAiTrackUris,
      excludedAiTrackUris,
      planId: estimate.planId,
      playlistId: estimate.playlistId
    });
  };

  const { breakdown } = estimate;

  return (
    <div className="flex h-full min-w-0 flex-col overflow-hidden">
      <SheetHeader className="border-border border-b px-4 py-4 pr-11 sm:px-6 sm:py-5 sm:pr-12">
        <div className="flex flex-wrap items-center gap-2">
          <SheetTitle>Pre-Flight Diff Preview</SheetTitle>
          <Badge className="font-mono" variant="secondary">
            {estimate.reorderMode === 'full_shuffle' ? 'Full Shuffle' : 'Smart Diff (LIS)'}
          </Badge>
        </div>
        <SheetDescription>
          {decodeHtmlEntities(playlistName)} · Plan expires {formatRelativeTime(estimate.expiresAt)}
        </SheetDescription>
      </SheetHeader>

      {/* Live Stats & Breakdown Strip */}
      <div className="border-border bg-surface/60 space-y-3 border-b px-4 py-3.5 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-xs tabular-nums">
          <span className="text-foreground">
            Tracks:{' '}
            <strong>
              {estimate.diff.stats.current} → {liveFinalCount}
            </strong>{' '}
            <span className="text-muted-foreground">/ {estimate.diff.stats.target} target</span>
          </span>
          <span className="text-muted-foreground">
            ~{estimate.diff.stats.estimatedSpotifyWrites} Spotify writes
          </span>
        </div>

        <div className="flex flex-wrap gap-1.5 font-mono text-[11px] tabular-nums">
          {breakdown.aiAdded > 0 && <Badge variant="success">+{breakdown.aiAdded} AI</Badge>}
          {breakdown.vipReadded > 0 && <Badge variant="default">+{breakdown.vipReadded} VIP</Badge>}
          {breakdown.duplicates > 0 && (
            <Badge variant="outline">-{breakdown.duplicates} Dupes</Badge>
          )}
          {breakdown.expired > 0 && <Badge variant="outline">-{breakdown.expired} Expired</Badge>}
          {breakdown.artistLimit > 0 && (
            <Badge variant="outline">-{breakdown.artistLimit} Artist Cap</Badge>
          )}
          {breakdown.sizeLimit > 0 && (
            <Badge variant="outline">-{breakdown.sizeLimit} Size Limit</Badge>
          )}
          {breakdown.unsupportedFormat > 0 && (
            <Badge variant="outline">-{breakdown.unsupportedFormat} Unsupported</Badge>
          )}
        </div>
      </div>

      {/* Scrollable Body */}
      <ScrollArea className="flex-1 px-4 py-4 sm:px-6">
        <div className="space-y-6 pb-4">
          {(estimate.warnings.length > 0 || estimate.hasEpisodes || estimate.hasLocalTracks) && (
            <div className="border-warning/40 bg-warning/10 text-foreground space-y-1.5 rounded-lg border p-3.5 text-xs">
              <div className="text-warning flex items-center gap-2 font-semibold">
                <AlertTriangle className="h-4 w-4" />
                Pre-Flight Warnings
              </div>
              <ul className="text-muted-foreground list-disc space-y-1 pl-5">
                {estimate.warnings.map((warning, idx) => (
                  <li key={idx}>{warning}</li>
                ))}
                {estimate.hasLocalTracks && (
                  <li>Local tracks detected and excluded from automated curation.</li>
                )}
                {estimate.hasEpisodes && (
                  <li>Podcast episodes detected and excluded from automated curation.</li>
                )}
              </ul>
            </div>
          )}

          {/* Additions */}
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-foreground flex items-center gap-2 text-sm font-semibold">
                <PlusCircle className="text-primary h-4 w-4" />
                Additions ({estimate.diff.added.length})
              </h3>
            </div>

            {estimate.diff.added.length === 0 ? (
              <p className="border-border text-muted-foreground rounded-lg border border-dashed p-4 text-xs">
                No new tracks will be added in this run.
              </p>
            ) : (
              <div className="space-y-2.5">
                {estimate.diff.added.map((track) => {
                  const decision: TrackDecision = decisions[track.uri] ?? 'keep';
                  const isSkipped = decision !== 'keep';
                  const spotifyUrl = toSpotifyOpenUrl(track.uri);
                  const trackName = decodeHtmlEntities(track.name);
                  const artistName = decodeHtmlEntities(track.artist);

                  return (
                    <div
                      className={cn(
                        'border-border bg-card space-y-2.5 rounded-xl border p-3.5 transition-opacity',
                        isSkipped && 'opacity-55'
                      )}
                      key={track.uri}
                    >
                      <div className="flex items-start gap-3">
                        {track.imageUrl ? (
                          <img
                            alt={trackName}
                            className="border-border/60 h-11 w-11 shrink-0 rounded-md border object-cover"
                            src={track.imageUrl}
                          />
                        ) : (
                          <div className="border-border bg-muted text-muted-foreground flex h-11 w-11 shrink-0 items-center justify-center rounded-md border">
                            <Sparkles className="h-4 w-4" />
                          </div>
                        )}

                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <p className="text-foreground truncate text-sm font-semibold">
                              {trackName}
                            </p>
                            <Badge variant={track.reason === 'vip_readd' ? 'warning' : 'default'}>
                              {track.reason === 'vip_readd' ? 'VIP Re-add' : 'AI Pick'}
                            </Badge>
                            {track.decisionConfidence !== undefined && (
                              <Badge className="font-mono tabular-nums" variant="success">
                                <ShieldCheck className="h-3 w-3" />
                                Decision {Math.round(track.decisionConfidence * 100)}%
                              </Badge>
                            )}
                          </div>
                          <p className="text-muted-foreground truncate text-xs">{artistName}</p>
                        </div>

                        {spotifyUrl && (
                          <Button asChild size="icon-sm" variant="ghost">
                            <a
                              aria-label={`Open ${trackName} in Spotify`}
                              href={spotifyUrl}
                              rel="noopener noreferrer"
                              target="_blank"
                            >
                              <ExternalLink className="h-3.5 w-3.5" />
                            </a>
                          </Button>
                        )}
                      </div>

                      {track.reasoning && (
                        <p className="bg-surface text-muted-foreground rounded-lg px-3 py-2 text-xs leading-relaxed">
                          <span className="text-foreground font-medium">AI Reasoning: </span>
                          {track.reasoning}
                        </p>
                      )}

                      {track.reason === 'ai_suggestion' && (
                        <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                          <Button
                            onClick={() => setTrackDecision(track.uri, 'keep')}
                            size="sm"
                            type="button"
                            variant={decision === 'keep' ? 'subtle' : 'outline'}
                          >
                            <Check className="h-3.5 w-3.5" />
                            Keep
                          </Button>
                          <Button
                            onClick={() => setTrackDecision(track.uri, 'exclude')}
                            size="sm"
                            type="button"
                            variant={decision === 'exclude' ? 'secondary' : 'outline'}
                          >
                            <XCircle className="h-3.5 w-3.5" />
                            Exclude
                          </Button>
                          <Button
                            onClick={() => setTrackDecision(track.uri, 'ban')}
                            size="sm"
                            type="button"
                            variant={decision === 'ban' ? 'destructive' : 'outline'}
                          >
                            <Ban className="h-3.5 w-3.5" />
                            Never Suggest
                          </Button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          <Separator />

          {/* Removals */}
          <section className="space-y-3">
            <h3 className="text-foreground flex items-center gap-2 text-sm font-semibold">
              <MinusCircle className="text-destructive h-4 w-4" />
              Removals ({estimate.diff.removed.length})
            </h3>

            {estimate.diff.removed.length === 0 ? (
              <p className="border-border text-muted-foreground rounded-lg border border-dashed p-4 text-xs">
                No existing tracks will be removed.
              </p>
            ) : (
              <div className="space-y-2">
                {estimate.diff.removed.map((track, idx) => {
                  const spotifyUrl = toSpotifyOpenUrl(track.uri);
                  const trackName = decodeHtmlEntities(track.name);
                  const artistName = decodeHtmlEntities(track.artist);

                  return (
                    <div
                      className="border-border bg-card/70 flex items-center gap-3 rounded-lg border px-3 py-2.5"
                      key={`${track.uri}-${idx}`}
                    >
                      <div className="min-w-0 flex-1">
                        <p className="text-foreground truncate text-sm font-medium">{trackName}</p>
                        <p className="text-muted-foreground truncate text-xs">{artistName}</p>
                      </div>
                      <Badge variant="destructive">{REMOVAL_REASON_LABELS[track.reason]}</Badge>
                      {spotifyUrl && (
                        <Button asChild size="icon-sm" variant="ghost">
                          <a
                            aria-label={`Open ${trackName} in Spotify`}
                            href={spotifyUrl}
                            rel="noopener noreferrer"
                            target="_blank"
                          >
                            <ExternalLink className="h-3.5 w-3.5" />
                          </a>
                        </Button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Kept VIP Tracks */}
          {estimate.diff.keptMandatory.length > 0 && (
            <>
              <Separator />
              <section className="space-y-2.5">
                <h3 className="text-foreground flex items-center gap-2 text-sm font-semibold">
                  <Crown className="text-primary h-4 w-4" />
                  Preserved VIP Tracks ({estimate.diff.keptMandatory.length})
                </h3>
                <div className="flex flex-wrap gap-1.5">
                  {estimate.diff.keptMandatory.map((vip) => (
                    <Badge key={vip.uri} variant="outline">
                      {decodeHtmlEntities(vip.name)} — {decodeHtmlEntities(vip.artist)}
                    </Badge>
                  ))}
                </div>
              </section>
            </>
          )}
        </div>
      </ScrollArea>

      {/* Sticky Footer */}
      <div className="border-border bg-surface flex flex-col gap-3 border-t px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <p className="text-muted-foreground font-mono text-xs tabular-nums">
          {excludedAiTrackUris.length} excluded · {bannedAiTrackUris.length} banned
        </p>

        <div className="flex items-center gap-2.5">
          <Button disabled={isApplying} onClick={onClose} type="button" variant="outline">
            Cancel
          </Button>
          <Button disabled={isApplying} onClick={() => void handleConfirm()} type="button">
            {isApplying ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Applying...
              </>
            ) : (
              'Confirm & Apply'
            )}
          </Button>
        </div>
      </div>
    </div>
  );
}
