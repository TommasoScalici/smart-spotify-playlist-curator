import { getPlaylistDocId, toSpotifyOpenUrl } from '@smart-spotify-curator/shared';
import {
  Activity,
  Disc3,
  ExternalLink,
  History,
  LayoutGrid,
  LogOut,
  Moon,
  Plus,
  SlidersHorizontal,
  Sun
} from 'lucide-react';
import * as React from 'react';
import { useNavigate } from 'react-router-dom';

import { useTheme } from '@/app/ThemeProvider';
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
  CommandShortcut
} from '@/design/ui/command';
import { useAuth } from '@/features/auth/use-auth';
import { useConsoleShell } from '@/features/console/use-console-shell';
import { decodeHtmlEntities } from '@/lib/utils';

export function CommandPalette() {
  const navigate = useNavigate();
  const { logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const {
    activePlaylist,
    isCommandPaletteOpen,
    openAddPlaylist,
    playlists,
    setCommandPaletteOpen
  } = useConsoleShell();

  React.useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setCommandPaletteOpen(!isCommandPaletteOpen);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isCommandPaletteOpen, setCommandPaletteOpen]);

  const runAndClose = (action: () => void) => {
    setCommandPaletteOpen(false);
    action();
  };

  const activeDocId = activePlaylist ? getPlaylistDocId(activePlaylist.id) : null;
  const activeSpotifyUrl = activePlaylist ? toSpotifyOpenUrl(activePlaylist.id) : null;

  return (
    <CommandDialog onOpenChange={setCommandPaletteOpen} open={isCommandPaletteOpen}>
      <CommandInput placeholder="Search playlists, tabs, or console actions..." />
      <CommandList>
        <CommandEmpty>No matching commands found.</CommandEmpty>

        {playlists.length > 0 && (
          <CommandGroup heading="Playlists">
            {playlists.map((playlist) => {
              const docId = getPlaylistDocId(playlist.id);
              const name = decodeHtmlEntities(playlist.name);
              return (
                <CommandItem
                  key={playlist.id}
                  onSelect={() => runAndClose(() => navigate(`/playlist/${docId}`))}
                  value={`playlist ${name}`}
                >
                  <Disc3 className="text-muted-foreground h-4 w-4" />
                  <span className="truncate">{name}</span>
                  <CommandShortcut>{playlist.settings.targetTotalTracks}t</CommandShortcut>
                </CommandItem>
              );
            })}
          </CommandGroup>
        )}

        {activePlaylist && activeDocId && (
          <>
            <CommandSeparator />
            <CommandGroup heading={decodeHtmlEntities(activePlaylist.name)}>
              <CommandItem
                onSelect={() =>
                  runAndClose(() => navigate(`/playlist/${activeDocId}?tab=overview`))
                }
              >
                <Activity className="text-muted-foreground h-4 w-4" />
                <span>Overview &amp; Health</span>
              </CommandItem>
              <CommandItem
                onSelect={() => runAndClose(() => navigate(`/playlist/${activeDocId}?tab=studio`))}
              >
                <SlidersHorizontal className="text-muted-foreground h-4 w-4" />
                <span>Curation Studio</span>
              </CommandItem>
              <CommandItem
                onSelect={() => runAndClose(() => navigate(`/playlist/${activeDocId}?tab=history`))}
              >
                <History className="text-muted-foreground h-4 w-4" />
                <span>History &amp; Diff</span>
              </CommandItem>
              {activeSpotifyUrl && (
                <CommandItem
                  onSelect={() =>
                    runAndClose(() => {
                      window.open(activeSpotifyUrl, '_blank', 'noopener,noreferrer');
                    })
                  }
                >
                  <ExternalLink className="text-muted-foreground h-4 w-4" />
                  <span>Open in Spotify</span>
                </CommandItem>
              )}
            </CommandGroup>
          </>
        )}

        <CommandSeparator />
        <CommandGroup heading="Console Actions">
          <CommandItem onSelect={() => runAndClose(() => navigate('/'))}>
            <LayoutGrid className="text-muted-foreground h-4 w-4" />
            <span>Global Dashboard</span>
          </CommandItem>
          <CommandItem onSelect={() => runAndClose(openAddPlaylist)}>
            <Plus className="text-primary h-4 w-4" />
            <span>Add Playlist from Spotify</span>
          </CommandItem>
          <CommandItem onSelect={() => runAndClose(toggleTheme)}>
            {theme === 'dark' ? (
              <Sun className="text-muted-foreground h-4 w-4" />
            ) : (
              <Moon className="text-muted-foreground h-4 w-4" />
            )}
            <span>Switch to {theme === 'dark' ? 'Light' : 'Dark'} Mode</span>
          </CommandItem>
          <CommandItem onSelect={() => runAndClose(() => void logout())}>
            <LogOut className="text-muted-foreground h-4 w-4" />
            <span>Sign Out</span>
          </CommandItem>
        </CommandGroup>
      </CommandList>
    </CommandDialog>
  );
}
