import {
  type ActivityRun,
  type ApplyCurationRequest,
  type CurationEstimate,
  getPlaylistDocId,
  type PlaylistConfig,
  toSpotifyOpenUrl
} from '@smart-spotify-curator/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  ArrowUpDown,
  AudioWaveform,
  CheckCircle2,
  Clock,
  Disc3,
  ExternalLink,
  History,
  Loader2,
  Play,
  Plus,
  Search,
  SlidersHorizontal,
  Sparkles
} from 'lucide-react';
import * as React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';

import { Badge } from '@/design/ui/badge';
import { Button } from '@/design/ui/button';
import { Card, CardContent } from '@/design/ui/card';
import { Input } from '@/design/ui/input';
import { Progress } from '@/design/ui/progress';
import { Skeleton } from '@/design/ui/skeleton';
import { useConsoleShell } from '@/features/console/use-console-shell';
import { useGlobalRuns } from '@/features/history/hooks/use-runs';
import { PreFlightDrawer } from '@/features/preflight/PreFlightDrawer';
import { rpcClient } from '@/lib/rpc-client';
import { decodeHtmlEntities, formatRelativeTime } from '@/lib/utils';

type SortMode = 'name' | 'stale';

const STALE_THRESHOLD_MS = 14 * 24 * 60 * 60 * 1000;

export function DashboardPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { isLoadingPlaylists, openAddPlaylist, playlists } = useConsoleShell();
  const { activeRuns, isLoading: isLoadingRuns, runs } = useGlobalRuns();

  const [filterText, setFilterText] = React.useState('');
  const [sortMode, setSortMode] = React.useState<SortMode>('name');
  const [simulatingUri, setSimulatingUri] = React.useState<null | string>(null);
  const [preFlightTarget, setPreFlightTarget] = React.useState<{
    estimate: CurationEstimate;
    playlistName: string;
  } | null>(null);
  const [preFlightOpen, setPreFlightOpen] = React.useState(false);

  const simulateMutation = useMutation({
    mutationFn: (playlistId: string) => rpcClient.simulateCuration({ playlistId }),
    onError: (err) => {
      const message = err instanceof Error ? err.message : 'Failed to simulate curation.';
      toast.error(message);
    }
  });

  const applyMutation = useMutation({
    mutationFn: (input: ApplyCurationRequest) => rpcClient.applyCuration(input),
    onError: (err) => {
      const message = err instanceof Error ? err.message : 'Failed to apply curation.';
      toast.error(message);
    },
    onSuccess: (res, variables) => {
      void queryClient.invalidateQueries({ queryKey: ['playlist-overview', variables.playlistId] });
      toast.success(
        `Curation applied (+${res.diff.added.length} / -${res.diff.removed.length} tracks)`
      );
    }
  });

  const [nowMs] = React.useState(() => Date.now());

  const latestCompletedRunByPlaylist = React.useMemo(() => {
    const map = new Map<string, ActivityRun>();
    for (const run of runs) {
      if (run.state === 'completed' && !map.has(run.playlistId)) {
        map.set(run.playlistId, run);
      }
    }
    return map;
  }, [runs]);

  const activeRunPlaylistSet = React.useMemo(
    () => new Set(activeRuns.map((run) => run.playlistId)),
    [activeRuns]
  );

  const fleetStats = React.useMemo(() => {
    let aiEnabledCount = 0;
    let totalTargetTracks = 0;
    let totalVipTracks = 0;
    let needsAttentionCount = 0;

    for (const playlist of playlists) {
      if (playlist.aiGeneration.enabled) aiEnabledCount += 1;
      totalTargetTracks += playlist.settings.targetTotalTracks;
      totalVipTracks += playlist.mandatoryTracks.length;
      if (isPlaylistStale(playlist, nowMs)) needsAttentionCount += 1;
    }

    return {
      aiEnabledCount,
      needsAttentionCount,
      totalTargetTracks,
      totalVipTracks
    };
  }, [nowMs, playlists]);

  const visiblePlaylists = React.useMemo(() => {
    const query = filterText.trim().toLowerCase();
    const filtered = query
      ? playlists.filter((item) => decodeHtmlEntities(item.name).toLowerCase().includes(query))
      : [...playlists];

    if (sortMode === 'stale') {
      filtered.sort((a, b) => getLastCuratedTimestamp(a) - getLastCuratedTimestamp(b));
    } else {
      filtered.sort((a, b) => a.name.localeCompare(b.name));
    }

    return filtered;
  }, [filterText, playlists, sortMode]);

  const handleSimulate = async (playlist: PlaylistConfig) => {
    setSimulatingUri(playlist.id);
    try {
      const estimate = await simulateMutation.mutateAsync(playlist.id);
      setPreFlightTarget({ estimate, playlistName: playlist.name });
      setPreFlightOpen(true);
    } finally {
      setSimulatingUri(null);
    }
  };

  const handleApply = async (payload: ApplyCurationRequest) => {
    await applyMutation.mutateAsync(payload);
    setPreFlightOpen(false);
    setPreFlightTarget(null);
  };

  if (isLoadingPlaylists) {
    return (
      <div className="mx-auto w-full max-w-6xl space-y-6 px-4 py-6 sm:px-6">
        <div className="space-y-2">
          <Skeleton className="h-8 w-52" />
          <Skeleton className="h-4 w-72" />
        </div>
        <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, idx) => (
            <Skeleton className="h-24 rounded-xl" key={idx} />
          ))}
        </div>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 3 }).map((_, idx) => (
            <Skeleton className="h-44 rounded-xl" key={idx} />
          ))}
        </div>
      </div>
    );
  }

  if (playlists.length === 0) {
    return (
      <div className="flex flex-1 items-center justify-center px-4 py-10">
        <Card className="bg-card/60 w-full max-w-lg border-dashed">
          <CardContent className="flex flex-col items-center space-y-4 p-8 text-center sm:p-10">
            <div className="bg-primary/15 text-primary ring-primary/25 flex h-14 w-14 items-center justify-center rounded-2xl ring-1">
              <AudioWaveform className="h-7 w-7" />
            </div>
            <div className="space-y-1.5">
              <h1 className="text-foreground text-xl font-semibold tracking-tight">
                Welcome to Sonic Console
              </h1>
              <p className="text-muted-foreground text-sm">
                Import your first Spotify playlist to inspect its health, pin VIP tracks, and
                preview AI curation diffs before touching Spotify.
              </p>
            </div>
            <div className="flex items-center gap-3 pt-2">
              <Button onClick={openAddPlaylist}>
                <Plus className="h-4 w-4" />
                Add Playlist from Spotify
              </Button>
            </div>
            <p className="text-muted-foreground font-mono text-xs">
              Tip: Press <kbd className="border-border rounded border px-1.5 py-0.5">⌘K</kbd>{' '}
              anytime to open the Command Palette
            </p>
          </CardContent>
        </Card>
      </div>
    );
  }

  const recentRuns = runs.slice(0, 8);

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6 px-4 py-5 sm:px-6 sm:py-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0 space-y-1">
          <h1 className="text-foreground text-2xl font-bold tracking-tight">Command Center</h1>
          <p className="text-muted-foreground text-sm">
            Instant fleet overview across your managed Spotify playlists.
          </p>
        </div>

        <Button className="w-full sm:w-auto" onClick={openAddPlaylist} size="sm">
          <Plus className="h-4 w-4" />
          Add Playlist
        </Button>
      </div>

      {/* Active Runs Banner */}
      {activeRuns.length > 0 && (
        <div className="space-y-2.5">
          {activeRuns.map((run) => (
            <Card className="border-primary/40 bg-primary/5" key={run.id}>
              <CardContent className="space-y-2.5 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2">
                    <Loader2 className="text-primary h-4 w-4 shrink-0 animate-spin" />
                    <span className="text-foreground truncate text-sm font-semibold">
                      {decodeHtmlEntities(run.playlistName)}
                    </span>
                    <Badge variant="default">
                      {run.kind === 'quick_cleanup' ? 'Quick Cleanup' : 'Curation'}
                    </Badge>
                  </div>
                  <span className="text-primary font-mono text-xs font-semibold tabular-nums">
                    {run.progress}%
                  </span>
                </div>
                <p className="text-muted-foreground text-xs">{run.step}</p>
                <Progress value={run.progress} />
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Fleet KPI Grid */}
      <section
        aria-label="Fleet summary"
        className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4"
      >
        <Card>
          <CardContent className="space-y-1.5 p-4 sm:p-5">
            <p className="text-muted-foreground text-xs font-medium">Managed Playlists</p>
            <p className="text-foreground font-mono text-2xl font-semibold tabular-nums">
              {playlists.length}
            </p>
            <p className="text-muted-foreground font-mono text-xs tabular-nums">
              {fleetStats.aiEnabledCount} AI enabled
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="space-y-1.5 p-4 sm:p-5">
            <p className="text-muted-foreground text-xs font-medium">Total Target Tracks</p>
            <p className="text-foreground font-mono text-2xl font-semibold tabular-nums">
              {fleetStats.totalTargetTracks}
            </p>
            <p className="text-muted-foreground font-mono text-xs tabular-nums">
              {fleetStats.totalVipTracks} VIP pinned
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="space-y-1.5 p-4 sm:p-5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-muted-foreground text-xs font-medium">Needs Attention</p>
              <Clock className="text-muted-foreground h-3.5 w-3.5" />
            </div>
            <p className="text-foreground font-mono text-2xl font-semibold tabular-nums">
              {fleetStats.needsAttentionCount}
            </p>
            <div>
              {fleetStats.needsAttentionCount === 0 ? (
                <Badge variant="success">All fresh</Badge>
              ) : (
                <Badge variant="warning">Never curated / &gt;14d</Badge>
              )}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="space-y-1.5 p-4 sm:p-5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-muted-foreground text-xs font-medium">Recent Activity</p>
              <History className="text-muted-foreground h-3.5 w-3.5" />
            </div>
            <p className="text-foreground font-mono text-2xl font-semibold tabular-nums">
              {runs.length}
            </p>
            <p className="text-muted-foreground truncate font-mono text-xs">
              {runs[0] ? `Last ${formatRelativeTime(runs[0].createdAt)}` : 'No runs yet'}
            </p>
          </CardContent>
        </Card>
      </section>

      {/* Playlist Fleet Grid */}
      <section className="space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="text-foreground text-base font-semibold tracking-tight">
            Playlist Fleet ({visiblePlaylists.length})
          </h2>

          <div className="flex flex-wrap items-center gap-2">
            {playlists.length > 2 && (
              <div className="relative min-w-0 flex-1 sm:w-56 sm:flex-none">
                <Search className="text-muted-foreground pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2" />
                <Input
                  aria-label="Filter managed playlists"
                  className="h-8 pl-8 text-xs"
                  onChange={(e) => setFilterText(e.target.value)}
                  placeholder="Filter playlists..."
                  value={filterText}
                />
              </div>
            )}

            <Button
              onClick={() => setSortMode((prev) => (prev === 'name' ? 'stale' : 'name'))}
              size="sm"
              type="button"
              variant="outline"
            >
              <ArrowUpDown className="h-3.5 w-3.5" />
              {sortMode === 'name' ? 'Sort: Name' : 'Sort: Needs Refresh'}
            </Button>
          </div>
        </div>

        {visiblePlaylists.length === 0 ? (
          <Card className="border-dashed">
            <CardContent className="text-muted-foreground py-10 text-center text-sm">
              No managed playlists match &ldquo;{filterText}&rdquo;.
            </CardContent>
          </Card>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {visiblePlaylists.map((playlist) => {
              const docId = getPlaylistDocId(playlist.id);
              const title = decodeHtmlEntities(playlist.name);
              const spotifyUrl = toSpotifyOpenUrl(playlist.id);
              const isStale = isPlaylistStale(playlist, nowMs);
              const isRunning = activeRunPlaylistSet.has(playlist.id);
              const isSimulatingThis = simulatingUri === playlist.id;
              const latestRun = latestCompletedRunByPlaylist.get(playlist.id);
              const reorderLabel =
                playlist.curationRules.reorderMode === 'full_shuffle'
                  ? 'Full Shuffle'
                  : 'Smart Diff';
              const aiLabel = !playlist.aiGeneration.enabled
                ? 'AI Off'
                : playlist.aiGeneration.model === 'gemini-4-neon'
                  ? '4 Neon'
                  : 'Helium';

              return (
                <Card
                  className="hover:border-border/90 hover:bg-surface-elevated/80 flex min-w-0 flex-col justify-between transition-colors"
                  key={playlist.id}
                >
                  <CardContent className="space-y-4 p-4 sm:p-5">
                    <Link
                      className="group flex min-w-0 items-start gap-3.5"
                      to={`/playlist/${docId}`}
                    >
                      {playlist.imageUrl ? (
                        <img
                          alt={title}
                          className="border-border/60 h-12 w-12 shrink-0 rounded-lg border object-cover"
                          src={playlist.imageUrl}
                        />
                      ) : (
                        <div className="border-border bg-muted text-muted-foreground flex h-12 w-12 shrink-0 items-center justify-center rounded-lg border">
                          <Disc3 className="h-5 w-5" />
                        </div>
                      )}

                      <div className="min-w-0 flex-1 space-y-1">
                        <h3 className="text-foreground group-hover:text-primary truncate text-sm font-semibold">
                          {title}
                        </h3>
                        <div className="flex flex-wrap items-center gap-1.5">
                          {!playlist.lastCuratedAt ? (
                            <Badge variant="warning">Never curated</Badge>
                          ) : isStale ? (
                            <Badge variant="warning">
                              Stale · {formatRelativeTime(playlist.lastCuratedAt)}
                            </Badge>
                          ) : (
                            <Badge variant="success">
                              {formatRelativeTime(playlist.lastCuratedAt)}
                            </Badge>
                          )}
                        </div>
                      </div>
                    </Link>

                    <div className="flex flex-wrap items-center gap-1.5 font-mono text-[11px] tabular-nums">
                      <Badge variant="outline">{playlist.settings.targetTotalTracks} tracks</Badge>
                      <Badge variant="secondary">{reorderLabel}</Badge>
                      <Badge variant={playlist.aiGeneration.enabled ? 'default' : 'outline'}>
                        <Sparkles className="h-3 w-3" />
                        {aiLabel}
                      </Badge>
                    </div>

                    {latestRun?.diff && (
                      <p className="text-muted-foreground font-mono text-[11px] tabular-nums">
                        Last diff: +{latestRun.diff.added.length} / -{latestRun.diff.removed.length}{' '}
                        ({latestRun.diff.stats.final} total)
                      </p>
                    )}
                  </CardContent>

                  <div className="border-border bg-surface/50 flex items-center gap-2 border-t px-4 py-3">
                    <Button
                      className="flex-1"
                      disabled={isRunning || simulateMutation.isPending}
                      onClick={() => void handleSimulate(playlist)}
                      size="sm"
                      type="button"
                    >
                      {isSimulatingThis ? (
                        <>
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          Simulating...
                        </>
                      ) : (
                        <>
                          <Play className="h-3.5 w-3.5" />
                          Simulate
                        </>
                      )}
                    </Button>

                    <Button
                      onClick={() => navigate(`/playlist/${docId}?tab=studio`)}
                      size="sm"
                      type="button"
                      variant="outline"
                    >
                      <SlidersHorizontal className="h-3.5 w-3.5" />
                      Studio
                    </Button>

                    {spotifyUrl && (
                      <Button asChild size="icon-sm" variant="ghost">
                        <a
                          aria-label={`Open ${title} in Spotify`}
                          href={spotifyUrl}
                          rel="noopener noreferrer"
                          target="_blank"
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                        </a>
                      </Button>
                    )}
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </section>

      {/* Global Recent Activity Feed */}
      <section className="space-y-3">
        <h2 className="text-foreground text-base font-semibold tracking-tight">
          Global Recent Activity
        </h2>

        {isLoadingRuns ? (
          <Skeleton className="h-32 w-full rounded-xl" />
        ) : recentRuns.length === 0 ? (
          <Card className="border-dashed">
            <CardContent className="text-muted-foreground py-8 text-center text-xs">
              No curation or Quick Cleanup runs recorded yet.
            </CardContent>
          </Card>
        ) : (
          <Card>
            <CardContent className="divide-border divide-y p-0">
              {recentRuns.map((run) => {
                const docId = getPlaylistDocId(run.playlistId);
                const isError = run.state === 'error';
                const isRunning = run.state === 'running';

                return (
                  <Link
                    className="hover:bg-accent/50 flex flex-col gap-2 px-4 py-3 transition-colors sm:flex-row sm:items-center sm:justify-between"
                    key={run.id}
                    to={`/playlist/${docId}?tab=history`}
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      {isRunning ? (
                        <Loader2 className="text-primary h-4 w-4 shrink-0 animate-spin" />
                      ) : isError ? (
                        <AlertCircle className="text-destructive h-4 w-4 shrink-0" />
                      ) : (
                        <CheckCircle2 className="text-primary h-4 w-4 shrink-0" />
                      )}
                      <div className="min-w-0">
                        <p className="text-foreground truncate text-sm font-medium">
                          {decodeHtmlEntities(run.playlistName)}
                        </p>
                        <p className="text-muted-foreground truncate text-xs">{run.step}</p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 sm:shrink-0">
                      <Badge variant={run.kind === 'quick_cleanup' ? 'secondary' : 'default'}>
                        {run.kind === 'quick_cleanup' ? 'Quick Cleanup' : 'Curation'}
                      </Badge>
                      {run.diff && (
                        <span className="text-muted-foreground font-mono text-xs tabular-nums">
                          +{run.diff.added.length} / -{run.diff.removed.length}
                        </span>
                      )}
                      <span className="text-muted-foreground font-mono text-xs">
                        {formatRelativeTime(run.createdAt)}
                      </span>
                    </div>
                  </Link>
                );
              })}
            </CardContent>
          </Card>
        )}
      </section>

      <PreFlightDrawer
        estimate={preFlightTarget?.estimate ?? null}
        isApplying={applyMutation.isPending}
        onApply={handleApply}
        onOpenChange={setPreFlightOpen}
        open={preFlightOpen}
        playlistName={preFlightTarget?.playlistName ?? ''}
      />
    </div>
  );
}

function getLastCuratedTimestamp(playlist: PlaylistConfig): number {
  if (!playlist.lastCuratedAt) return 0;
  const parsed = new Date(playlist.lastCuratedAt).getTime();
  return Number.isNaN(parsed) ? 0 : parsed;
}

function isPlaylistStale(playlist: PlaylistConfig, nowMs: number): boolean {
  if (!playlist.lastCuratedAt) return true;
  const parsed = new Date(playlist.lastCuratedAt).getTime();
  if (Number.isNaN(parsed)) return true;
  return nowMs - parsed > STALE_THRESHOLD_MS;
}
