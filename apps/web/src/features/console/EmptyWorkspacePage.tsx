import { getPlaylistDocId } from '@smart-spotify-curator/shared';
import { AudioWaveform, Plus } from 'lucide-react';
import { Navigate } from 'react-router-dom';

import { Button } from '@/design/ui/button';
import { Card, CardContent } from '@/design/ui/card';
import { Skeleton } from '@/design/ui/skeleton';
import { useConsoleShell } from '@/features/console/use-console-shell';

export function EmptyWorkspacePage() {
  const { isLoadingPlaylists, openAddPlaylist, playlists } = useConsoleShell();

  if (isLoadingPlaylists) {
    return (
      <div className="mx-auto max-w-4xl space-y-4 p-8">
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-44 w-full rounded-xl" />
      </div>
    );
  }

  if (playlists.length > 0) {
    return <Navigate replace to={`/playlist/${getPlaylistDocId(playlists[0].id)}`} />;
  }

  return (
    <div className="flex flex-1 items-center justify-center p-6">
      <Card className="bg-card/60 w-full max-w-lg border-dashed">
        <CardContent className="flex flex-col items-center space-y-4 p-10 text-center">
          <div className="bg-primary/15 text-primary ring-primary/25 flex h-14 w-14 items-center justify-center rounded-2xl ring-1">
            <AudioWaveform className="h-7 w-7" />
          </div>
          <div className="space-y-1.5">
            <h1 className="text-foreground text-xl font-semibold tracking-tight">
              Welcome to Sonic Console
            </h1>
            <p className="text-muted-foreground text-sm">
              Import your first Spotify playlist to inspect its health, pin VIP tracks, and preview
              AI curation diffs before touching Spotify.
            </p>
          </div>
          <div className="flex items-center gap-3 pt-2">
            <Button onClick={openAddPlaylist}>
              <Plus className="h-4 w-4" />
              Add Playlist from Spotify
            </Button>
          </div>
          <p className="text-muted-foreground font-mono text-xs">
            Tip: Press <kbd className="border-border rounded border px-1.5 py-0.5">⌘K</kbd> anytime
            to open the Command Palette
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
