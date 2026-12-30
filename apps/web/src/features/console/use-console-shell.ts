import { type PlaylistConfig } from '@smart-spotify-curator/shared';
import * as React from 'react';

export interface ConsoleContextValue {
  activePlaylist: null | PlaylistConfig;
  isAddPlaylistOpen: boolean;
  isCommandPaletteOpen: boolean;
  isLoadingPlaylists: boolean;
  isSidebarCollapsed: boolean;
  openAddPlaylist: () => void;
  playlists: PlaylistConfig[];
  setAddPlaylistOpen: (open: boolean) => void;
  setCommandPaletteOpen: (open: boolean) => void;
  toggleSidebar: () => void;
}

export const ConsoleContext = React.createContext<ConsoleContextValue | undefined>(undefined);

export function useConsoleShell(): ConsoleContextValue {
  const ctx = React.useContext(ConsoleContext);
  if (!ctx) {
    throw new Error('useConsoleShell must be used within ConsoleProvider');
  }
  return ctx;
}
