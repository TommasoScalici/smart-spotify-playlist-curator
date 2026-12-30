import { type ActivityRun, type PlaylistConfig } from '@smart-spotify-curator/shared';
import {
  AlertTriangle,
  Clock,
  Crown,
  Loader2,
  Play,
  RefreshCw,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Users
} from 'lucide-react';
import * as React from 'react';

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger
} from '@/design/ui/alert-dialog';
import { Badge } from '@/design/ui/badge';
import { Button } from '@/design/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/design/ui/card';
import { Progress } from '@/design/ui/progress';
import { Skeleton } from '@/design/ui/skeleton';
import {
  usePlaylistOverview,
  useQuickCleanupMutation
} from '@/features/overview/hooks/use-playlist-overview';
import { cn, decodeHtmlEntities } from '@/lib/utils';

interface OverviewTabProps {
  activeRun: ActivityRun | null;
  isSimulating: boolean;
  onOpenStudio: () => void;
  onSimulate: () => void;
  playlist: PlaylistConfig;
}

export function OverviewTab({
  activeRun,
  isSimulating,
  onOpenStudio,
  onSimulate,
  playlist
}: OverviewTabProps) {
  const overviewQuery = usePlaylistOverview(playlist.id);
  const quickCleanupMutation = useQuickCleanupMutation(playlist.id);
  const [cleanupDialogOpen, setCleanupDialogOpen] = React.useState(false);

  const isBusy = isSimulating || Boolean(activeRun) || quickCleanupMutation.isPending;
  const health = overviewQuery.data;

  const handleConfirmCleanup = async () => {
    setCleanupDialogOpen(false);
    await quickCleanupMutation.mutateAsync();
  };

  const trackCoveragePct = health
    ? Math.min(100, Math.round((health.totalTracks / Math.max(1, health.targetTracks)) * 100))
    : 0;
  const maxArtistCount = health?.topArtists[0]?.count ?? 1;

  return (
    <div className="space-y-6">
      {/* Real-time active run progress banner */}
      {activeRun && (
        <Card className="border-primary/40 bg-primary/5">
          <CardContent className="space-y-3 p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Loader2 className="text-primary h-4 w-4 animate-spin" />
                <Badge variant="default">
                  {activeRun.kind === 'quick_cleanup' ? 'Quick Cleanup' : 'Curation'}
                </Badge>
                <span className="text-foreground text-sm font-medium">{activeRun.step}</span>
              </div>
              <span className="text-primary font-mono text-xs font-semibold tabular-nums">
                {activeRun.progress}%
              </span>
            </div>
            <Progress value={activeRun.progress} />
          </CardContent>
        </Card>
      )}

      {/* Action Launchpad Bar */}
      <Card className="bg-surface/60">
        <CardContent className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            <h2 className="text-foreground text-base font-semibold tracking-tight">
              Curation Launchpad
            </h2>
            <p className="text-muted-foreground text-sm">
              Simulate a dry-run diff with AI discovery, or run deterministic Quick Cleanup.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Button disabled={isBusy} onClick={onSimulate}>
              {isSimulating ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Simulating...
                </>
              ) : (
                <>
                  <Play className="h-4 w-4" />
                  Simulate Curation
                </>
              )}
            </Button>

            <AlertDialog onOpenChange={setCleanupDialogOpen} open={cleanupDialogOpen}>
              <AlertDialogTrigger asChild>
                <Button disabled={isBusy} variant="outline">
                  {quickCleanupMutation.isPending ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Cleaning...
                    </>
                  ) : (
                    <>
                      <Trash2 className="h-4 w-4" />
                      Quick Cleanup
                    </>
                  )}
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Run Deterministic Quick Cleanup?</AlertDialogTitle>
                  <AlertDialogDescription>
                    This removes duplicates, expired tracks, and artist-cap overflows without AI
                    additions, then reorders using{' '}
                    <span className="text-foreground font-mono font-medium">
                      {playlist.curationRules.reorderMode}
                    </span>
                    .
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Cancel</AlertDialogCancel>
                  <AlertDialogAction onClick={() => void handleConfirmCleanup()}>
                    Run Quick Cleanup
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>

            <Button
              aria-label="Refresh Diagnostics"
              disabled={overviewQuery.isFetching}
              onClick={() => void overviewQuery.refetch()}
              size="icon"
              variant="ghost"
            >
              <RefreshCw className={cn('h-4 w-4', overviewQuery.isFetching && 'animate-spin')} />
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Health KPI Grid */}
      {overviewQuery.isLoading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, idx) => (
            <Card key={idx}>
              <CardContent className="space-y-3 p-5">
                <Skeleton className="h-4 w-24" />
                <Skeleton className="h-8 w-20" />
                <Skeleton className="h-2 w-full" />
              </CardContent>
            </Card>
          ))}
        </div>
      ) : overviewQuery.isError ? (
        <Card className="border-destructive/30 bg-destructive/5">
          <CardContent className="flex flex-col items-start justify-between gap-3 p-5 sm:flex-row sm:items-center">
            <div className="flex items-center gap-3">
              <AlertTriangle className="text-destructive h-5 w-5" />
              <div>
                <p className="text-foreground text-sm font-medium">
                  Unable to load live Spotify diagnostics
                </p>
                <p className="text-muted-foreground text-xs">
                  {overviewQuery.error instanceof Error
                    ? overviewQuery.error.message
                    : 'Please verify your Spotify session and try again.'}
                </p>
              </div>
            </div>
            <Button onClick={() => void overviewQuery.refetch()} size="sm" variant="outline">
              Retry
            </Button>
          </CardContent>
        </Card>
      ) : health ? (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Card>
              <CardContent className="space-y-3 p-5">
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground text-xs font-medium">Tracks / Target</span>
                  <Badge className="font-mono tabular-nums" variant="outline">
                    {trackCoveragePct}%
                  </Badge>
                </div>
                <p className="text-foreground font-mono text-2xl font-semibold tabular-nums">
                  {health.totalTracks}{' '}
                  <span className="text-muted-foreground text-sm font-normal">
                    / {health.targetTracks}
                  </span>
                </p>
                <Progress value={trackCoveragePct} />
              </CardContent>
            </Card>

            <Card>
              <CardContent className="space-y-2.5 p-5">
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground text-xs font-medium">Expiry Radar</span>
                  <Clock className="text-muted-foreground h-4 w-4" />
                </div>
                <p className="text-foreground font-mono text-2xl font-semibold tabular-nums">
                  {health.expiredCount}{' '}
                  <span className="text-muted-foreground text-xs font-normal">expired</span>
                </p>
                <div className="flex items-center gap-2">
                  {health.expiredCount === 0 && health.expiringSoonCount === 0 ? (
                    <Badge variant="success">All fresh</Badge>
                  ) : (
                    <Badge
                      className="font-mono tabular-nums"
                      variant={health.expiredCount > 0 ? 'destructive' : 'warning'}
                    >
                      {health.expiringSoonCount} expiring in 7d
                    </Badge>
                  )}
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="space-y-2.5 p-5">
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground text-xs font-medium">
                    Hygiene &amp; Age
                  </span>
                  <Badge
                    className="font-mono tabular-nums"
                    variant={health.duplicateCount > 0 ? 'warning' : 'success'}
                  >
                    {health.duplicateCount} dupes
                  </Badge>
                </div>
                <p className="text-foreground font-mono text-2xl font-semibold tabular-nums">
                  {Math.round(health.averageTrackAgeDays)}d
                </p>
                <p className="text-muted-foreground font-mono text-xs tabular-nums">
                  Avg age vs {playlist.curationRules.maxTrackAgeDays}d limit
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="space-y-2.5 p-5">
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground text-xs font-medium">VIP &amp; Reach</span>
                  <Crown className="text-primary h-4 w-4" />
                </div>
                <p className="text-foreground font-mono text-2xl font-semibold tabular-nums">
                  {health.vipPresentCount}{' '}
                  <span className="text-muted-foreground text-sm font-normal">
                    / {health.vipTotalCount} VIP
                  </span>
                </p>
                <div className="text-muted-foreground flex items-center gap-3 font-mono text-xs tabular-nums">
                  <span className="inline-flex items-center gap-1">
                    <Users className="h-3.5 w-3.5" />
                    {health.uniqueArtistsCount} artists
                  </span>
                  <span>{health.followers.toLocaleString()} followers</span>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Top Artists & Studio Snapshot */}
          <div className="grid gap-4 lg:grid-cols-5">
            <Card className="lg:col-span-3">
              <CardHeader className="pb-3">
                <CardTitle>Top Artists Distribution</CardTitle>
                <CardDescription>
                  Artists exceeding the cap ({playlist.curationRules.maxTracksPerArtist} tracks) are
                  highlighted.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                {health.topArtists.length === 0 ? (
                  <p className="text-muted-foreground text-sm">No tracks analyzed yet.</p>
                ) : (
                  health.topArtists.map((item) => {
                    const overCap = item.count > playlist.curationRules.maxTracksPerArtist;
                    const widthPct = Math.max(8, Math.round((item.count / maxArtistCount) * 100));
                    return (
                      <div className="space-y-1" key={item.artist}>
                        <div className="flex items-center justify-between text-xs">
                          <span className="text-foreground truncate font-medium">
                            {decodeHtmlEntities(item.artist)}
                          </span>
                          <span
                            className={cn(
                              'font-mono tabular-nums',
                              overCap ? 'text-warning font-semibold' : 'text-muted-foreground'
                            )}
                          >
                            {item.count} {overCap ? '(over cap)' : 'tracks'}
                          </span>
                        </div>
                        <div className="bg-secondary h-1.5 w-full overflow-hidden rounded-full">
                          <div
                            className={cn(
                              'h-full rounded-full transition-all',
                              overCap ? 'bg-warning' : 'bg-primary'
                            )}
                            style={{ width: `${widthPct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })
                )}
              </CardContent>
            </Card>

            <Card className="lg:col-span-2">
              <CardHeader className="pb-3">
                <CardTitle>Studio Snapshot</CardTitle>
                <CardDescription>Active curation rules &amp; AI profile.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex flex-wrap gap-1.5">
                  <Badge className="font-mono" variant="secondary">
                    {playlist.curationRules.reorderMode === 'full_shuffle'
                      ? 'Full Shuffle'
                      : 'Smart Diff (LIS)'}
                  </Badge>
                  <Badge variant={playlist.aiGeneration.enabled ? 'default' : 'outline'}>
                    <Sparkles className="h-3 w-3" />
                    {playlist.aiGeneration.enabled
                      ? `${playlist.aiGeneration.model} (+${playlist.aiGeneration.tracksToAdd})`
                      : 'AI Off'}
                  </Badge>
                  {playlist.aiGeneration.isInstrumentalOnly && (
                    <Badge variant="outline">Instrumental Only</Badge>
                  )}
                  {!playlist.curationRules.allowExplicit && (
                    <Badge variant="outline">Clean Only</Badge>
                  )}
                </div>

                <div className="border-border bg-surface rounded-lg border p-3">
                  <p className="text-muted-foreground text-[11px] font-medium tracking-wider uppercase">
                    Vibe Brief
                  </p>
                  <p className="text-foreground mt-1 line-clamp-4 text-xs leading-relaxed">
                    {playlist.settings.vibePrompt.trim() ||
                      'No custom vibe prompt set. Reference artists and playlist context will guide AI curation.'}
                  </p>
                </div>

                <Button className="w-full" onClick={onOpenStudio} size="sm" variant="outline">
                  <SlidersHorizontal className="h-3.5 w-3.5" />
                  Edit in Studio
                </Button>
              </CardContent>
            </Card>
          </div>
        </>
      ) : null}
    </div>
  );
}
