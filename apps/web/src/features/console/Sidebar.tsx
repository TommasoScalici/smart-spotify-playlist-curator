import { getPlaylistDocId, SCHEMA_VERSION } from '@smart-spotify-curator/shared';
import {
  AudioWaveform,
  Disc3,
  LayoutGrid,
  LogOut,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Search,
  Sun
} from 'lucide-react';
import { Link, NavLink } from 'react-router-dom';

import { useTheme } from '@/app/ThemeProvider';
import { Badge } from '@/design/ui/badge';
import { Button } from '@/design/ui/button';
import { ScrollArea } from '@/design/ui/scroll-area';
import { Separator } from '@/design/ui/separator';
import { Skeleton } from '@/design/ui/skeleton';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/design/ui/tooltip';
import { useAuth } from '@/features/auth/use-auth';
import { useConsoleShell } from '@/features/console/use-console-shell';
import { cn, decodeHtmlEntities } from '@/lib/utils';

interface SidebarProps {
  collapsed?: boolean;
  fullWidth?: boolean;
  onNavigate?: () => void;
  showCollapseToggle?: boolean;
}

export function Sidebar({
  collapsed = false,
  fullWidth = false,
  onNavigate,
  showCollapseToggle = true
}: SidebarProps) {
  const { logout, profile } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { isLoadingPlaylists, openAddPlaylist, playlists, setCommandPaletteOpen, toggleSidebar } =
    useConsoleShell();

  const version = typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : SCHEMA_VERSION;

  return (
    <aside
      className={cn(
        'border-border bg-surface flex h-full flex-col border-r transition-[width] duration-200',
        fullWidth ? 'w-full border-r-0' : collapsed ? 'w-[72px]' : 'w-68'
      )}
    >
      {/* Brand header */}
      <div
        className={cn(
          'border-border flex h-14 items-center border-b px-3',
          collapsed ? 'justify-center' : 'justify-between'
        )}
      >
        {!collapsed && (
          <Link className="flex items-center gap-2.5 overflow-hidden" onClick={onNavigate} to="/">
            <div className="bg-primary/15 text-primary ring-primary/25 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ring-1">
              <AudioWaveform className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="text-foreground truncate text-sm font-semibold tracking-tight">
                  Sonic Console
                </span>
                <Badge className="px-1.5 py-0 font-mono text-[10px]" variant="outline">
                  {version}
                </Badge>
              </div>
            </div>
          </Link>
        )}

        {showCollapseToggle && (
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
                onClick={toggleSidebar}
                size="icon-sm"
                variant="ghost"
              >
                {collapsed ? (
                  <PanelLeftOpen className="h-4 w-4" />
                ) : (
                  <PanelLeftClose className="h-4 w-4" />
                )}
              </Button>
            </TooltipTrigger>
            <TooltipContent side="right">
              {collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            </TooltipContent>
          </Tooltip>
        )}
      </div>

      {/* Command Palette Trigger */}
      <div className="p-2.5">
        {collapsed ? (
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                aria-label="Open Command Palette"
                className="w-full"
                onClick={() => setCommandPaletteOpen(true)}
                size="icon"
                variant="outline"
              >
                <Search className="h-4 w-4" />
              </Button>
            </TooltipTrigger>
            <TooltipContent side="right">Command Palette (⌘K)</TooltipContent>
          </Tooltip>
        ) : (
          <Button
            className="text-muted-foreground w-full justify-between px-3 font-normal"
            onClick={() => setCommandPaletteOpen(true)}
            size="sm"
            variant="outline"
          >
            <span className="flex items-center gap-2">
              <Search className="h-3.5 w-3.5" />
              Jump to...
            </span>
            <kbd className="border-border bg-background text-muted-foreground rounded border px-1.5 py-0.5 font-mono text-[10px]">
              ⌘K
            </kbd>
          </Button>
        )}
      </div>

      {/* Dashboard NavLink */}
      <div className="px-2 pb-1">
        {collapsed ? (
          <Tooltip>
            <TooltipTrigger asChild>
              <NavLink
                aria-label="Dashboard"
                className={({ isActive }) =>
                  cn(
                    'flex items-center justify-center rounded-lg p-2 text-sm transition-colors',
                    isActive
                      ? 'bg-accent text-foreground ring-border shadow-2xs ring-1'
                      : 'text-muted-foreground hover:bg-accent/60 hover:text-foreground'
                  )
                }
                end
                onClick={onNavigate}
                to="/"
              >
                <LayoutGrid className="h-4 w-4" />
              </NavLink>
            </TooltipTrigger>
            <TooltipContent side="right">Dashboard</TooltipContent>
          </Tooltip>
        ) : (
          <NavLink
            className={({ isActive }) =>
              cn(
                'flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm font-medium transition-colors',
                isActive
                  ? 'bg-accent text-foreground ring-border shadow-2xs ring-1'
                  : 'text-muted-foreground hover:bg-accent/60 hover:text-foreground'
              )
            }
            end
            onClick={onNavigate}
            to="/"
          >
            <LayoutGrid className="h-4 w-4 shrink-0" />
            <span>Dashboard</span>
          </NavLink>
        )}
      </div>

      {/* Playlists header */}
      <div
        className={cn(
          'flex items-center px-3 pt-1 pb-1.5',
          collapsed ? 'justify-center' : 'justify-between'
        )}
      >
        {!collapsed && (
          <span className="text-muted-foreground text-[11px] font-semibold tracking-wider uppercase">
            Playlists ({playlists.length})
          </span>
        )}
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              aria-label="Add playlist"
              onClick={openAddPlaylist}
              size="icon-sm"
              variant="ghost"
            >
              <Plus className="h-4 w-4" />
            </Button>
          </TooltipTrigger>
          <TooltipContent side="right">Add Playlist from Spotify</TooltipContent>
        </Tooltip>
      </div>

      {/* Playlists list */}
      <ScrollArea className="flex-1 px-2">
        {isLoadingPlaylists ? (
          <div className="space-y-1.5 py-1">
            {Array.from({ length: 4 }).map((_, idx) => (
              <div className="flex items-center gap-2.5 rounded-lg p-2" key={idx}>
                <Skeleton className="h-9 w-9 shrink-0 rounded-md" />
                {!collapsed && (
                  <div className="flex-1 space-y-1.5">
                    <Skeleton className="h-3.5 w-28" />
                    <Skeleton className="h-2.5 w-16" />
                  </div>
                )}
              </div>
            ))}
          </div>
        ) : playlists.length === 0 ? (
          !collapsed && (
            <div className="border-border rounded-lg border border-dashed px-3 py-5 text-center">
              <p className="text-muted-foreground text-xs">No managed playlists yet.</p>
              <Button className="mt-2.5" onClick={openAddPlaylist} size="sm" variant="subtle">
                <Plus className="h-3.5 w-3.5" />
                Add Playlist
              </Button>
            </div>
          )
        ) : (
          <nav aria-label="Managed playlists" className="space-y-1 py-1">
            {playlists.map((playlist) => {
              const docId = getPlaylistDocId(playlist.id);
              const title = decodeHtmlEntities(playlist.name);
              const modeLabel =
                playlist.curationRules.reorderMode === 'full_shuffle'
                  ? 'Full Shuffle'
                  : 'Smart Diff';

              return (
                <NavLink
                  className={({ isActive }) =>
                    cn(
                      'group flex items-center gap-2.5 rounded-lg px-2 py-2 text-sm transition-colors',
                      collapsed && 'justify-center px-1',
                      isActive
                        ? 'bg-accent text-foreground ring-border shadow-2xs ring-1'
                        : 'text-muted-foreground hover:bg-accent/60 hover:text-foreground'
                    )
                  }
                  key={playlist.id}
                  onClick={onNavigate}
                  title={collapsed ? title : undefined}
                  to={`/playlist/${docId}`}
                >
                  {playlist.imageUrl ? (
                    <img
                      alt={title}
                      className="border-border/60 h-9 w-9 shrink-0 rounded-md border object-cover"
                      src={playlist.imageUrl}
                    />
                  ) : (
                    <div className="border-border bg-muted text-muted-foreground flex h-9 w-9 shrink-0 items-center justify-center rounded-md border">
                      <Disc3 className="h-4 w-4" />
                    </div>
                  )}

                  {!collapsed && (
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm leading-tight font-medium">{title}</p>
                      <p className="text-muted-foreground mt-0.5 truncate font-mono text-[11px] tabular-nums">
                        {playlist.settings.targetTotalTracks}t · {modeLabel}
                      </p>
                    </div>
                  )}
                </NavLink>
              );
            })}
          </nav>
        )}
      </ScrollArea>

      <Separator />

      {/* Footer: User & Theme */}
      <div
        className={cn(
          'flex items-center gap-2 p-2.5',
          collapsed ? 'flex-col justify-center' : 'justify-between'
        )}
      >
        <div className={cn('flex min-w-0 items-center gap-2', collapsed && 'justify-center')}>
          {profile?.avatarUrl ? (
            <img
              alt={profile.displayName ?? profile.spotifyId}
              className="border-border h-8 w-8 shrink-0 rounded-full border object-cover"
              src={profile.avatarUrl}
            />
          ) : (
            <div className="bg-primary/15 text-primary flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-semibold">
              {(profile?.displayName ?? profile?.spotifyId ?? 'S').slice(0, 1).toUpperCase()}
            </div>
          )}

          {!collapsed && (
            <div className="min-w-0">
              <p className="text-foreground truncate text-xs font-medium">
                {profile?.displayName ?? profile?.spotifyId ?? 'Spotify User'}
              </p>
              <p className="text-muted-foreground truncate font-mono text-[10px]">
                {profile?.product ?? 'premium'}
              </p>
            </div>
          )}
        </div>

        <div className={cn('flex items-center gap-1', collapsed && 'flex-col')}>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
                onClick={toggleTheme}
                size="icon-sm"
                variant="ghost"
              >
                {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
              </Button>
            </TooltipTrigger>
            <TooltipContent side="right">
              {theme === 'dark' ? 'Light mode' : 'Dark mode'}
            </TooltipContent>
          </Tooltip>

          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                aria-label="Sign out"
                onClick={() => void logout()}
                size="icon-sm"
                variant="ghost"
              >
                <LogOut className="h-4 w-4" />
              </Button>
            </TooltipTrigger>
            <TooltipContent side="right">Sign out</TooltipContent>
          </Tooltip>
        </div>
      </div>
    </aside>
  );
}
