import { getPlaylistDocId } from '@smart-spotify-curator/shared';
import { Activity, Disc3, History, SlidersHorizontal } from 'lucide-react';
import { useParams, useSearchParams } from 'react-router-dom';

import { Button } from '@/design/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/design/ui/card';
import { Skeleton } from '@/design/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/design/ui/tabs';
import { PlaylistHeader } from '@/features/console/PlaylistHeader';
import { useConsoleShell } from '@/features/console/use-console-shell';

type WorkspaceTab = 'history' | 'overview' | 'studio';

export function PlaylistWorkspacePage() {
  const { playlistDocId } = useParams<{ playlistDocId: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const { isLoadingPlaylists, openAddPlaylist, playlists } = useConsoleShell();

  const activeTab = parseTab(searchParams.get('tab'));
  const playlist = playlists.find((item) => getPlaylistDocId(item.id) === playlistDocId) ?? null;

  const handleTabChange = (nextTab: string) => {
    setSearchParams({ tab: parseTab(nextTab) }, { replace: true });
  };

  if (isLoadingPlaylists) {
    return (
      <div className="mx-auto max-w-6xl space-y-6 p-6">
        <div className="flex items-center gap-5">
          <Skeleton className="h-24 w-24 rounded-xl" />
          <div className="space-y-3">
            <Skeleton className="h-5 w-48" />
            <Skeleton className="h-8 w-72" />
          </div>
        </div>
        <Skeleton className="h-10 w-80" />
        <Skeleton className="h-64 w-full rounded-xl" />
      </div>
    );
  }

  if (!playlist) {
    return (
      <div className="flex flex-1 items-center justify-center p-6">
        <Card className="max-w-md text-center">
          <CardHeader>
            <div className="bg-muted text-muted-foreground mx-auto mb-2 flex h-11 w-11 items-center justify-center rounded-full">
              <Disc3 className="h-5 w-5" />
            </div>
            <CardTitle>Playlist Not Found</CardTitle>
            <CardDescription>
              This playlist is not currently managed in your Sonic Console.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button onClick={openAddPlaylist} variant="subtle">
              Add Playlist from Spotify
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="flex flex-1 flex-col">
      <PlaylistHeader playlist={playlist} />

      <div className="mx-auto w-full max-w-6xl flex-1 px-6 py-6">
        <Tabs onValueChange={handleTabChange} value={activeTab}>
          <TabsList>
            <TabsTrigger value="overview">
              <Activity className="h-4 w-4" />
              Overview &amp; Health
            </TabsTrigger>
            <TabsTrigger value="studio">
              <SlidersHorizontal className="h-4 w-4" />
              Curation Studio
            </TabsTrigger>
            <TabsTrigger value="history">
              <History className="h-4 w-4" />
              History &amp; Diff
            </TabsTrigger>
          </TabsList>

          <TabsContent value="overview">
            <Card>
              <CardHeader>
                <CardTitle>Overview &amp; Health</CardTitle>
                <CardDescription>
                  Live Spotify diagnostics, expiring-track radar, Quick Cleanup, and Pre-Flight
                  curation launchpad.
                </CardDescription>
              </CardHeader>
              <CardContent className="grid gap-4 sm:grid-cols-3">
                <div className="border-border bg-surface rounded-lg border p-4">
                  <p className="text-muted-foreground text-xs">Target Size</p>
                  <p className="mt-1 font-mono text-2xl font-semibold tabular-nums">
                    {playlist.settings.targetTotalTracks}
                  </p>
                </div>
                <div className="border-border bg-surface rounded-lg border p-4">
                  <p className="text-muted-foreground text-xs">Max Track Age</p>
                  <p className="mt-1 font-mono text-2xl font-semibold tabular-nums">
                    {playlist.curationRules.maxTrackAgeDays}d
                  </p>
                </div>
                <div className="border-border bg-surface rounded-lg border p-4">
                  <p className="text-muted-foreground text-xs">VIP Pinned Tracks</p>
                  <p className="mt-1 font-mono text-2xl font-semibold tabular-nums">
                    {playlist.mandatoryTracks.length}
                  </p>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="studio">
            <Card>
              <CardHeader>
                <CardTitle>Curation Studio</CardTitle>
                <CardDescription>
                  Vibe prompt, Gemini model selection, reorder strategy, reference artists, VIP
                  pins, and blacklist controls.
                </CardDescription>
              </CardHeader>
              <CardContent className="grid gap-4 sm:grid-cols-3">
                <div className="border-border bg-surface rounded-lg border p-4">
                  <p className="text-muted-foreground text-xs">Reorder Engine</p>
                  <p className="mt-1 font-mono text-sm font-semibold">
                    {playlist.curationRules.reorderMode}
                  </p>
                </div>
                <div className="border-border bg-surface rounded-lg border p-4">
                  <p className="text-muted-foreground text-xs">AI Model</p>
                  <p className="mt-1 font-mono text-sm font-semibold">
                    {playlist.aiGeneration.model}
                  </p>
                </div>
                <div className="border-border bg-surface rounded-lg border p-4">
                  <p className="text-muted-foreground text-xs">Reference Artists</p>
                  <p className="mt-1 font-mono text-sm font-semibold tabular-nums">
                    {playlist.settings.referenceArtists.length} configured
                  </p>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="history">
            <Card>
              <CardHeader>
                <CardTitle>History &amp; Diff</CardTitle>
                <CardDescription>
                  Real-time curation progress, per-track diff logs, and AI selection reasoning.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <p className="text-muted-foreground text-sm">
                  Run history and interactive diff inspection will appear here after your first
                  curation or Quick Cleanup.
                </p>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
}

function parseTab(raw: null | string): WorkspaceTab {
  if (raw === 'studio' || raw === 'history') return raw;
  return 'overview';
}
