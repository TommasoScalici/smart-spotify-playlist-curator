import {
  normalizeSpotifyUri,
  type SearchResult,
  toSpotifyOpenUrl
} from '@smart-spotify-curator/shared';
import { Ban, ExternalLink, Search, Trash2 } from 'lucide-react';
import * as React from 'react';

import { Badge } from '@/design/ui/badge';
import { Button } from '@/design/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/design/ui/card';
import { Input } from '@/design/ui/input';
import { Skeleton } from '@/design/ui/skeleton';
import {
  useAddBlacklistMutation,
  useBlacklist,
  useRemoveBlacklistMutation
} from '@/features/studio/hooks/use-studio';
import { SpotifySearchPopover } from '@/features/studio/SpotifySearchPopover';
import { decodeHtmlEntities, formatRelativeTime } from '@/lib/utils';

interface BlacklistManagerProps {
  playlistUri: string;
}

export function BlacklistManager({ playlistUri }: BlacklistManagerProps) {
  const { entries, error, isLoading } = useBlacklist(playlistUri);
  const addMutation = useAddBlacklistMutation(playlistUri);
  const removeMutation = useRemoveBlacklistMutation(playlistUri);
  const [filterText, setFilterText] = React.useState('');

  const excludedUris = React.useMemo(
    () => new Set(entries.map((entry) => normalizeSpotifyUri(entry.uri))),
    [entries]
  );

  const filteredEntries = React.useMemo(() => {
    const q = filterText.trim().toLowerCase();
    if (!q) return entries;
    return entries.filter(
      (entry) =>
        decodeHtmlEntities(entry.name).toLowerCase().includes(q) ||
        decodeHtmlEntities(entry.artist).toLowerCase().includes(q)
    );
  }, [entries, filterText]);

  const handleBanTrack = (result: SearchResult) => {
    void addMutation.mutateAsync({
      artist: result.artist ?? 'Unknown Artist',
      imageUrl: result.imageUrl,
      name: result.name,
      uri: result.uri
    });
  };

  return (
    <Card>
      <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <CardTitle>Blacklist &amp; Cooldown</CardTitle>
            <Badge className="font-mono tabular-nums" variant="outline">
              {entries.length}
            </Badge>
          </div>
          <CardDescription>
            Tracks banned permanently (&ldquo;Never Suggest&rdquo;) or on 90-day expiry cooldown.
          </CardDescription>
        </div>

        <SpotifySearchPopover
          buttonLabel="Ban Track"
          excludedUris={excludedUris}
          onSelect={handleBanTrack}
          placeholder="Search track to ban..."
          type="track"
        />
      </CardHeader>

      <CardContent className="space-y-4">
        {entries.length > 0 && (
          <div className="relative">
            <Search className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2" />
            <Input
              aria-label="Filter blacklisted tracks"
              className="pl-9"
              onChange={(e) => setFilterText(e.target.value)}
              placeholder="Filter blacklisted tracks..."
              value={filterText}
            />
          </div>
        )}

        {isLoading ? (
          <div className="space-y-2">
            <Skeleton className="h-12 w-full rounded-lg" />
            <Skeleton className="h-12 w-full rounded-lg" />
          </div>
        ) : error ? (
          <p className="text-destructive text-xs">{error.message}</p>
        ) : filteredEntries.length === 0 ? (
          <div className="border-border text-muted-foreground rounded-lg border border-dashed py-7 text-center text-xs">
            {entries.length === 0
              ? 'No blacklisted tracks yet.'
              : 'No blacklisted tracks match your filter.'}
          </div>
        ) : (
          <div className="space-y-2">
            {filteredEntries.map((entry) => {
              const spotifyUrl = toSpotifyOpenUrl(entry.uri);
              const trackName = decodeHtmlEntities(entry.name);
              const artistName = decodeHtmlEntities(entry.artist);
              const isPermanent = entry.reason === 'user_rejected';

              return (
                <div
                  className="border-border bg-surface/60 flex items-center gap-3 rounded-lg border px-3 py-2.5"
                  key={entry.uri}
                >
                  {entry.imageUrl ? (
                    <img
                      alt={trackName}
                      className="h-10 w-10 shrink-0 rounded object-cover"
                      src={entry.imageUrl}
                    />
                  ) : (
                    <div className="bg-muted text-muted-foreground flex h-10 w-10 shrink-0 items-center justify-center rounded">
                      <Ban className="h-4 w-4" />
                    </div>
                  )}

                  <div className="min-w-0 flex-1">
                    <p className="text-foreground truncate text-sm font-medium">{trackName}</p>
                    <p className="text-muted-foreground truncate text-xs">{artistName}</p>
                  </div>

                  <Badge variant={isPermanent ? 'destructive' : 'warning'}>
                    {isPermanent
                      ? 'Permanent'
                      : `Cooldown · ${formatRelativeTime(entry.expiresAt)}`}
                  </Badge>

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

                  <Button
                    aria-label={`Unban ${trackName}`}
                    disabled={removeMutation.isPending}
                    onClick={() => void removeMutation.mutateAsync(entry.uri)}
                    size="icon-sm"
                    type="button"
                    variant="ghost"
                  >
                    <Trash2 className="text-muted-foreground hover:text-destructive h-3.5 w-3.5" />
                  </Button>
                </div>
              );
            })}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
