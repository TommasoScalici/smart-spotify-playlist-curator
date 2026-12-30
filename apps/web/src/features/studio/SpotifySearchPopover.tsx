import {
  normalizeSpotifyUri,
  type SearchResult,
  type SearchType
} from '@smart-spotify-curator/shared';
import { Check, Disc3, Plus, Search } from 'lucide-react';
import * as React from 'react';

import { Badge } from '@/design/ui/badge';
import { Button } from '@/design/ui/button';
import { Input } from '@/design/ui/input';
import { Popover, PopoverContent, PopoverTrigger } from '@/design/ui/popover';
import { ScrollArea } from '@/design/ui/scroll-area';
import { Skeleton } from '@/design/ui/skeleton';
import { useSpotifySearch } from '@/features/studio/hooks/use-studio';
import { decodeHtmlEntities } from '@/lib/utils';

interface SpotifySearchPopoverProps {
  buttonLabel: string;
  excludedUris: ReadonlySet<string>;
  onSelect: (result: SearchResult) => void;
  placeholder: string;
  type: Extract<SearchType, 'artist' | 'track'>;
}

export function SpotifySearchPopover({
  buttonLabel,
  excludedUris,
  onSelect,
  placeholder,
  type
}: SpotifySearchPopoverProps) {
  const [open, setOpen] = React.useState(false);
  const [query, setQuery] = React.useState('');
  const searchQuery = useSpotifySearch(query, type);

  const handleSelect = (item: SearchResult) => {
    const normalized = normalizeSpotifyUri(item.uri);
    if (excludedUris.has(normalized)) return;
    onSelect(item);
    setOpen(false);
    setQuery('');
  };

  const results = searchQuery.data?.results ?? [];

  return (
    <Popover onOpenChange={setOpen} open={open}>
      <PopoverTrigger asChild>
        <Button size="sm" type="button" variant="outline">
          <Plus className="h-3.5 w-3.5" />
          {buttonLabel}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-[min(20rem,calc(100vw-2rem))] p-0">
        <div className="border-border border-b p-2.5">
          <div className="relative">
            <Search className="text-muted-foreground pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2" />
            <Input
              autoFocus
              className="h-8 pl-8 text-xs"
              onChange={(e) => setQuery(e.target.value)}
              placeholder={placeholder}
              value={query}
            />
          </div>
        </div>

        <ScrollArea className="max-h-64 p-1.5">
          {query.trim().length < 2 ? (
            <p className="text-muted-foreground py-6 text-center text-xs">
              Type at least 2 characters to search Spotify.
            </p>
          ) : searchQuery.isLoading ? (
            <div className="space-y-1.5 p-1">
              {Array.from({ length: 4 }).map((_, idx) => (
                <div className="flex items-center gap-2.5 p-1.5" key={idx}>
                  <Skeleton className="h-8 w-8 rounded-md" />
                  <div className="flex-1 space-y-1">
                    <Skeleton className="h-3 w-32" />
                    <Skeleton className="h-2.5 w-20" />
                  </div>
                </div>
              ))}
            </div>
          ) : searchQuery.isError ? (
            <p className="text-destructive py-6 text-center text-xs">
              {searchQuery.error instanceof Error
                ? searchQuery.error.message
                : 'Spotify search failed.'}
            </p>
          ) : results.length === 0 ? (
            <p className="text-muted-foreground py-6 text-center text-xs">No results found.</p>
          ) : (
            <div className="space-y-0.5">
              {results.map((item) => {
                const normalized = normalizeSpotifyUri(item.uri);
                const isAdded = excludedUris.has(normalized);
                const displayName = decodeHtmlEntities(item.name);
                const displayArtist = item.artist ? decodeHtmlEntities(item.artist) : null;

                return (
                  <button
                    className="hover:bg-accent flex w-full cursor-pointer items-center gap-2.5 rounded-md px-2 py-1.5 text-left transition-colors disabled:cursor-default disabled:opacity-55"
                    disabled={isAdded}
                    key={normalized}
                    onClick={() => handleSelect(item)}
                    type="button"
                  >
                    {item.imageUrl ? (
                      <img
                        alt={displayName}
                        className="h-8 w-8 shrink-0 rounded object-cover"
                        src={item.imageUrl}
                      />
                    ) : (
                      <div className="bg-muted text-muted-foreground flex h-8 w-8 shrink-0 items-center justify-center rounded">
                        <Disc3 className="h-4 w-4" />
                      </div>
                    )}

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <p className="text-foreground truncate text-xs font-medium">
                          {displayName}
                        </p>
                        {item.explicit && (
                          <Badge className="px-1 py-0 text-[9px]" variant="outline">
                            E
                          </Badge>
                        )}
                      </div>
                      {displayArtist && (
                        <p className="text-muted-foreground truncate text-[11px]">
                          {displayArtist}
                        </p>
                      )}
                    </div>

                    {isAdded ? (
                      <Check className="text-primary h-3.5 w-3.5 shrink-0" />
                    ) : (
                      <Plus className="text-muted-foreground h-3.5 w-3.5 shrink-0" />
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </ScrollArea>
      </PopoverContent>
    </Popover>
  );
}
