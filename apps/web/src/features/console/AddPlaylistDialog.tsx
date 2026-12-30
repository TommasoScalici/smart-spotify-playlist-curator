import {
  getPlaylistDocId,
  normalizeSpotifyUri,
  PlaylistConfigSchema,
  type SearchResult
} from '@smart-spotify-curator/shared';
import { Check, Disc3, Loader2, Plus, RefreshCw, Search } from 'lucide-react';
import * as React from 'react';
import { useNavigate } from 'react-router-dom';

import { Badge } from '@/design/ui/badge';
import { Button } from '@/design/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle
} from '@/design/ui/dialog';
import { Input } from '@/design/ui/input';
import { ScrollArea } from '@/design/ui/scroll-area';
import { Skeleton } from '@/design/ui/skeleton';
import {
  useCreatePlaylistMutation,
  useSpotifyUserPlaylists
} from '@/features/console/hooks/use-playlists';
import { useConsoleShell } from '@/features/console/use-console-shell';
import { decodeHtmlEntities } from '@/lib/utils';

export function AddPlaylistDialog() {
  const navigate = useNavigate();
  const { isAddPlaylistOpen, playlists, setAddPlaylistOpen } = useConsoleShell();
  const [searchQuery, setSearchQuery] = React.useState('');
  const [pendingUri, setPendingUri] = React.useState<null | string>(null);

  const spotifyPlaylistsQuery = useSpotifyUserPlaylists(isAddPlaylistOpen);
  const createMutation = useCreatePlaylistMutation();

  const managedUriSet = React.useMemo(
    () => new Set(playlists.map((item) => normalizeSpotifyUri(item.id))),
    [playlists]
  );

  const filteredResults = React.useMemo(() => {
    const raw = spotifyPlaylistsQuery.data?.playlists ?? [];
    const q = searchQuery.trim().toLowerCase();
    if (!q) return raw;
    return raw.filter((item) => {
      const name = decodeHtmlEntities(item.name).toLowerCase();
      const owner = item.owner?.toLowerCase() ?? '';
      return name.includes(q) || owner.includes(q);
    });
  }, [searchQuery, spotifyPlaylistsQuery.data?.playlists]);

  const handleSelectPlaylist = async (item: SearchResult) => {
    const normalizedUri = normalizeSpotifyUri(item.uri);
    if (managedUriSet.has(normalizedUri) || createMutation.isPending) return;

    setPendingUri(normalizedUri);
    try {
      const decodedName = decodeHtmlEntities(item.name).slice(0, 200);
      const decodedDescription = item.description
        ? decodeHtmlEntities(item.description).slice(0, 1000)
        : undefined;

      const config = PlaylistConfigSchema.parse({
        id: normalizedUri,
        imageUrl: item.imageUrl ?? null,
        name: decodedName,
        settings: {
          spotifyDescription: decodedDescription
        }
      });

      await createMutation.mutateAsync(config);
      setAddPlaylistOpen(false);
      setSearchQuery('');
      navigate(`/playlist/${getPlaylistDocId(config.id)}`);
    } finally {
      setPendingUri(null);
    }
  };

  return (
    <Dialog onOpenChange={setAddPlaylistOpen} open={isAddPlaylistOpen}>
      <DialogContent className="max-w-xl overflow-hidden p-0">
        <DialogHeader className="border-border border-b px-6 py-5">
          <DialogTitle>Add Playlist from Spotify</DialogTitle>
          <DialogDescription>
            Choose one of your Spotify playlists to manage in Sonic Console.
          </DialogDescription>
        </DialogHeader>

        <div className="border-border border-b px-6 py-3">
          <div className="relative">
            <Search className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2" />
            <Input
              aria-label="Filter your Spotify playlists"
              className="pl-9"
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter playlists by name or owner..."
              value={searchQuery}
            />
          </div>
        </div>

        <ScrollArea className="max-h-96 px-4 py-3">
          {spotifyPlaylistsQuery.isLoading ? (
            <div className="space-y-2 px-2 py-1">
              {Array.from({ length: 5 }).map((_, idx) => (
                <div className="flex items-center gap-3 rounded-lg p-2" key={idx}>
                  <Skeleton className="h-11 w-11 rounded-md" />
                  <div className="flex-1 space-y-2">
                    <Skeleton className="h-4 w-44" />
                    <Skeleton className="h-3 w-24" />
                  </div>
                </div>
              ))}
            </div>
          ) : spotifyPlaylistsQuery.isError ? (
            <div className="flex flex-col items-center justify-center gap-3 py-10 text-center">
              <p className="text-destructive text-sm">
                {spotifyPlaylistsQuery.error instanceof Error
                  ? spotifyPlaylistsQuery.error.message
                  : 'Unable to load your Spotify playlists.'}
              </p>
              <Button
                onClick={() => void spotifyPlaylistsQuery.refetch()}
                size="sm"
                variant="outline"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Retry
              </Button>
            </div>
          ) : filteredResults.length === 0 ? (
            <div className="text-muted-foreground py-10 text-center text-sm">
              No matching Spotify playlists found.
            </div>
          ) : (
            <div className="space-y-1">
              {filteredResults.map((item) => {
                const normalizedUri = normalizeSpotifyUri(item.uri);
                const isManaged = managedUriSet.has(normalizedUri);
                const isAdding = pendingUri === normalizedUri;
                const displayName = decodeHtmlEntities(item.name);

                return (
                  <button
                    className="hover:bg-accent flex w-full cursor-pointer items-center gap-3 rounded-lg px-3 py-2.5 text-left transition-colors disabled:cursor-default disabled:opacity-65"
                    disabled={isManaged || createMutation.isPending}
                    key={normalizedUri}
                    onClick={() => void handleSelectPlaylist(item)}
                    type="button"
                  >
                    {item.imageUrl ? (
                      <img
                        alt={displayName}
                        className="border-border/60 h-11 w-11 shrink-0 rounded-md border object-cover"
                        src={item.imageUrl}
                      />
                    ) : (
                      <div className="border-border bg-muted text-muted-foreground flex h-11 w-11 shrink-0 items-center justify-center rounded-md border">
                        <Disc3 className="h-5 w-5" />
                      </div>
                    )}

                    <div className="min-w-0 flex-1">
                      <p className="text-foreground truncate text-sm font-medium">{displayName}</p>
                      <p className="text-muted-foreground truncate text-xs">
                        {item.owner ? `by ${item.owner}` : 'Spotify Playlist'}
                      </p>
                    </div>

                    {isManaged ? (
                      <Badge variant="secondary">
                        <Check className="h-3 w-3" />
                        Managed
                      </Badge>
                    ) : isAdding ? (
                      <Loader2 className="text-primary h-4 w-4 animate-spin" />
                    ) : (
                      <span className="border-border bg-surface text-muted-foreground inline-flex h-8 w-8 items-center justify-center rounded-md border">
                        <Plus className="h-4 w-4" />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </ScrollArea>
      </DialogContent>
    </Dialog>
  );
}
