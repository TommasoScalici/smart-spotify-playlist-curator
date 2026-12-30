import { type PlaylistConfig, toSpotifyOpenUrl } from '@smart-spotify-curator/shared';
import { Disc3, ExternalLink, MoreHorizontal, Sparkles, Trash2 } from 'lucide-react';
import * as React from 'react';
import { useNavigate } from 'react-router-dom';

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle
} from '@/design/ui/alert-dialog';
import { Badge } from '@/design/ui/badge';
import { Button } from '@/design/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger
} from '@/design/ui/dropdown-menu';
import { useCoverTint } from '@/design/use-cover-tint';
import { useDeletePlaylistMutation } from '@/features/console/hooks/use-playlists';
import { decodeHtmlEntities, formatRelativeTime } from '@/lib/utils';

interface PlaylistHeaderProps {
  playlist: PlaylistConfig;
}

export function PlaylistHeader({ playlist }: PlaylistHeaderProps) {
  const navigate = useNavigate();
  const deleteMutation = useDeletePlaylistMutation();
  const [confirmRemoveOpen, setConfirmRemoveOpen] = React.useState(false);

  const { radialGradient } = useCoverTint(playlist.imageUrl);
  const title = decodeHtmlEntities(playlist.name);
  const description = playlist.settings.spotifyDescription
    ? decodeHtmlEntities(playlist.settings.spotifyDescription)
    : null;
  const spotifyUrl = toSpotifyOpenUrl(playlist.id);

  const reorderLabel =
    playlist.curationRules.reorderMode === 'full_shuffle' ? 'Full Shuffle' : 'Smart Diff · LIS';

  const aiLabel = !playlist.aiGeneration.enabled
    ? 'AI Off'
    : playlist.aiGeneration.model === 'gemini-4-neon'
      ? 'Gemini 4 Neon'
      : 'Gemini Helium';

  const handleConfirmRemove = async () => {
    await deleteMutation.mutateAsync(playlist.id);
    setConfirmRemoveOpen(false);
    navigate('/', { replace: true });
  };

  return (
    <header className="border-border bg-surface/60 relative overflow-hidden border-b">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 transition-opacity duration-500"
        style={{ background: radialGradient }}
      />

      <div className="relative mx-auto flex max-w-6xl flex-col gap-4 px-4 py-5 sm:flex-row sm:items-end sm:justify-between sm:gap-5 sm:px-6 sm:py-6">
        <div className="flex min-w-0 items-center gap-3.5 sm:gap-5">
          {playlist.imageUrl ? (
            <img
              alt={title}
              className="ring-border/70 h-16 w-16 shrink-0 rounded-xl object-cover shadow-lg ring-1 sm:h-24 sm:w-24"
              src={playlist.imageUrl}
            />
          ) : (
            <div className="border-border bg-card text-muted-foreground flex h-16 w-16 shrink-0 items-center justify-center rounded-xl border shadow-lg sm:h-24 sm:w-24">
              <Disc3 className="h-7 w-7 sm:h-9 sm:w-9" />
            </div>
          )}

          <div className="min-w-0 flex-1 space-y-2">
            <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
              <Badge className="font-mono tabular-nums" variant="outline">
                {playlist.settings.targetTotalTracks} tracks target
              </Badge>
              <Badge className="font-mono" variant="secondary">
                {reorderLabel}
              </Badge>
              <Badge variant={playlist.aiGeneration.enabled ? 'default' : 'outline'}>
                <Sparkles className="h-3 w-3" />
                {aiLabel}
              </Badge>
              <span className="text-muted-foreground font-mono text-xs">
                Last curated: {formatRelativeTime(playlist.lastCuratedAt)}
              </span>
            </div>

            <h1 className="text-foreground line-clamp-2 text-xl font-bold tracking-tight break-words sm:text-3xl">
              {title}
            </h1>

            {description && (
              <p className="text-muted-foreground line-clamp-2 max-w-2xl text-sm">{description}</p>
            )}
          </div>
        </div>

        <div className="flex w-full shrink-0 items-center gap-2 sm:w-auto">
          {spotifyUrl && (
            <Button asChild className="flex-1 sm:flex-none" size="sm" variant="outline">
              <a href={spotifyUrl} rel="noopener noreferrer" target="_blank">
                <ExternalLink className="h-3.5 w-3.5" />
                Open in Spotify
              </a>
            </Button>
          )}

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button aria-label="Playlist options" size="icon-sm" variant="outline">
                <MoreHorizontal className="h-4 w-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem
                className="text-destructive focus:text-destructive"
                onClick={() => setConfirmRemoveOpen(true)}
              >
                <Trash2 className="h-4 w-4" />
                Remove from Console
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      <AlertDialog onOpenChange={setConfirmRemoveOpen} open={confirmRemoveOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove &ldquo;{title}&rdquo; from Sonic Console?</AlertDialogTitle>
            <AlertDialogDescription>
              This only removes the curation configuration from Sonic Console. Your Spotify playlist
              and its tracks will remain untouched.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              disabled={deleteMutation.isPending}
              onClick={() => void handleConfirmRemove()}
            >
              {deleteMutation.isPending ? 'Removing...' : 'Remove'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </header>
  );
}
