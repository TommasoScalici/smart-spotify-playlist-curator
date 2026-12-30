import {
  type ApplyCurationRequest,
  type CurationEstimate,
  getPlaylistDocId
} from '@smart-spotify-curator/shared';
import { Activity, Disc3, History, SlidersHorizontal } from 'lucide-react';
import * as React from 'react';
import { useParams, useSearchParams } from 'react-router-dom';

import { Button } from '@/design/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/design/ui/card';
import { Skeleton } from '@/design/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/design/ui/tabs';
import { PlaylistHeader } from '@/features/console/PlaylistHeader';
import { useConsoleShell } from '@/features/console/use-console-shell';
import { HistoryTab } from '@/features/history/HistoryTab';
import { usePlaylistRuns } from '@/features/history/hooks/use-runs';
import {
  useApplyCurationMutation,
  useSimulateCurationMutation
} from '@/features/overview/hooks/use-playlist-overview';
import { OverviewTab } from '@/features/overview/OverviewTab';
import { PreFlightDrawer } from '@/features/preflight/PreFlightDrawer';
import { CurationStudioTab } from '@/features/studio/CurationStudioTab';

type WorkspaceTab = 'history' | 'overview' | 'studio';

export function PlaylistWorkspacePage() {
  const { playlistDocId } = useParams<{ playlistDocId: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const { isLoadingPlaylists, openAddPlaylist, playlists } = useConsoleShell();

  const activeTab = parseTab(searchParams.get('tab'));
  const playlist = playlists.find((item) => getPlaylistDocId(item.id) === playlistDocId) ?? null;
  const playlistUri = playlist?.id ?? '';

  const {
    activeRun,
    error: runsError,
    isLoading: isLoadingRuns,
    runs
  } = usePlaylistRuns(playlistUri);
  const simulateMutation = useSimulateCurationMutation(playlistUri);
  const applyMutation = useApplyCurationMutation(playlistUri);

  const [preFlightEstimate, setPreFlightEstimate] = React.useState<CurationEstimate | null>(null);
  const [preFlightOpen, setPreFlightOpen] = React.useState(false);

  const handleTabChange = (nextTab: string) => {
    setSearchParams({ tab: parseTab(nextTab) }, { replace: true });
  };

  const handleSimulate = async () => {
    if (!playlist) return;
    const estimate = await simulateMutation.mutateAsync();
    setPreFlightEstimate(estimate);
    setPreFlightOpen(true);
  };

  const handleApply = async (payload: ApplyCurationRequest) => {
    await applyMutation.mutateAsync(payload);
    setPreFlightOpen(false);
    setPreFlightEstimate(null);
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
    <div className="flex min-w-0 flex-1 flex-col">
      <PlaylistHeader playlist={playlist} />

      <div className="mx-auto w-full max-w-6xl min-w-0 flex-1 px-4 py-5 sm:px-6 sm:py-6">
        <Tabs onValueChange={handleTabChange} value={activeTab}>
          <TabsList className="grid w-full grid-cols-3 sm:inline-flex sm:w-auto">
            <TabsTrigger className="px-2 text-xs sm:px-3 sm:text-sm" value="overview">
              <Activity className="h-3.5 w-3.5 shrink-0 sm:h-4 sm:w-4" />
              <span className="sm:hidden">Overview</span>
              <span className="hidden sm:inline">Overview &amp; Health</span>
            </TabsTrigger>
            <TabsTrigger className="px-2 text-xs sm:px-3 sm:text-sm" value="studio">
              <SlidersHorizontal className="h-3.5 w-3.5 shrink-0 sm:h-4 sm:w-4" />
              <span className="sm:hidden">Studio</span>
              <span className="hidden sm:inline">Curation Studio</span>
            </TabsTrigger>
            <TabsTrigger className="px-2 text-xs sm:px-3 sm:text-sm" value="history">
              <History className="h-3.5 w-3.5 shrink-0 sm:h-4 sm:w-4" />
              <span className="sm:hidden">History</span>
              <span className="hidden sm:inline">History &amp; Diff</span>
            </TabsTrigger>
          </TabsList>

          <TabsContent value="overview">
            <OverviewTab
              activeRun={activeRun}
              isSimulating={simulateMutation.isPending}
              onOpenStudio={() => handleTabChange('studio')}
              onSimulate={() => void handleSimulate()}
              playlist={playlist}
            />
          </TabsContent>

          <TabsContent value="studio">
            <CurationStudioTab key={playlist.id} playlist={playlist} />
          </TabsContent>

          <TabsContent value="history">
            <HistoryTab error={runsError} isLoading={isLoadingRuns} runs={runs} />
          </TabsContent>
        </Tabs>
      </div>

      <PreFlightDrawer
        estimate={preFlightEstimate}
        isApplying={applyMutation.isPending}
        onApply={handleApply}
        onOpenChange={setPreFlightOpen}
        open={preFlightOpen}
        playlistName={playlist.name}
      />
    </div>
  );
}

function parseTab(raw: null | string): WorkspaceTab {
  if (raw === 'studio' || raw === 'history') return raw;
  return 'overview';
}
