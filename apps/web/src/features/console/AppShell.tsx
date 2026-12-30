import { getPlaylistDocId } from '@smart-spotify-curator/shared';
import { AudioWaveform, Menu, Search } from 'lucide-react';
import * as React from 'react';
import { Link, Outlet, useParams } from 'react-router-dom';

import { Button } from '@/design/ui/button';
import { Sheet, SheetContent, SheetDescription, SheetTitle, SheetTrigger } from '@/design/ui/sheet';
import { AddPlaylistDialog } from '@/features/console/AddPlaylistDialog';
import { CommandPalette } from '@/features/console/CommandPalette';
import { ConsoleProvider } from '@/features/console/ConsoleContext';
import { usePlaylists } from '@/features/console/hooks/use-playlists';
import { Sidebar } from '@/features/console/Sidebar';

export function AppShell() {
  const { playlistDocId } = useParams<{ playlistDocId: string }>();
  const { isLoading: isLoadingPlaylists, playlists } = usePlaylists();

  const [isAddPlaylistOpen, setAddPlaylistOpen] = React.useState(false);
  const [isCommandPaletteOpen, setCommandPaletteOpen] = React.useState(false);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = React.useState(false);
  const [isMobileNavOpen, setIsMobileNavOpen] = React.useState(false);

  const activePlaylist = React.useMemo(
    () => playlists.find((item) => getPlaylistDocId(item.id) === playlistDocId) ?? null,
    [playlistDocId, playlists]
  );

  const contextValue = React.useMemo(
    () => ({
      activePlaylist,
      isAddPlaylistOpen,
      isCommandPaletteOpen,
      isLoadingPlaylists,
      isSidebarCollapsed,
      openAddPlaylist: () => setAddPlaylistOpen(true),
      playlists,
      setAddPlaylistOpen,
      setCommandPaletteOpen,
      toggleSidebar: () => setIsSidebarCollapsed((prev) => !prev)
    }),
    [
      activePlaylist,
      isAddPlaylistOpen,
      isCommandPaletteOpen,
      isLoadingPlaylists,
      isSidebarCollapsed,
      playlists
    ]
  );

  return (
    <ConsoleProvider value={contextValue}>
      <div className="bg-background text-foreground flex min-h-screen w-full overflow-x-clip">
        {/* Desktop Persistent Sidebar */}
        <div className="hidden md:sticky md:top-0 md:block md:h-screen md:shrink-0">
          <Sidebar collapsed={isSidebarCollapsed} />
        </div>

        {/* Main Detail Pane */}
        <div className="flex min-w-0 flex-1 flex-col">
          {/* Mobile Top Bar */}
          <div className="border-border bg-surface sticky top-0 z-30 flex h-14 items-center justify-between border-b px-4 md:hidden">
            <Sheet onOpenChange={setIsMobileNavOpen} open={isMobileNavOpen}>
              <SheetTrigger asChild>
                <Button aria-label="Open navigation menu" size="icon-sm" variant="ghost">
                  <Menu className="h-5 w-5" />
                </Button>
              </SheetTrigger>
              <SheetContent className="w-[min(20rem,88vw)] p-0" hideCloseButton side="left">
                <SheetTitle className="sr-only">Navigation</SheetTitle>
                <SheetDescription className="sr-only">
                  Select a managed playlist or console action
                </SheetDescription>
                <Sidebar
                  collapsed={false}
                  fullWidth
                  onNavigate={() => setIsMobileNavOpen(false)}
                  showCollapseToggle={false}
                />
              </SheetContent>
            </Sheet>

            <Link className="flex items-center gap-2" to="/">
              <AudioWaveform className="text-primary h-4 w-4" />
              <span className="text-sm font-semibold tracking-tight">Sonic Console</span>
            </Link>

            <Button
              aria-label="Open Command Palette"
              onClick={() => setCommandPaletteOpen(true)}
              size="icon-sm"
              variant="ghost"
            >
              <Search className="h-4 w-4" />
            </Button>
          </div>

          <main className="flex min-w-0 flex-1 flex-col">
            <Outlet />
          </main>
        </div>

        <CommandPalette />
        <AddPlaylistDialog />
      </div>
    </ConsoleProvider>
  );
}
