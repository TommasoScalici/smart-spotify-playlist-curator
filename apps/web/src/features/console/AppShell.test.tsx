import { PlaylistConfigSchema } from '@smart-spotify-curator/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';

import { ThemeProvider } from '@/app/ThemeProvider';
import { TooltipProvider } from '@/design/ui/tooltip';
import { AppShell } from '@/features/console/AppShell';
import { PlaylistWorkspacePage } from '@/features/console/PlaylistWorkspacePage';

const samplePlaylist = PlaylistConfigSchema.parse({
  id: 'spotify:playlist:37i9dQZF1DXcBWIGoYBM5M',
  imageUrl: 'https://i.scdn.co/image/ab67706f00000002test',
  name: 'Instrumental Prog &amp; Math',
  settings: {
    targetTotalTracks: 45
  }
});

vi.mock('@/features/auth/use-auth', () => ({
  useAuth: () => ({
    isLoading: false,
    logout: vi.fn(),
    profile: {
      avatarUrl: null,
      displayName: 'Tommaso',
      email: 'tommaso@example.com',
      lastLoginAt: new Date().toISOString(),
      product: 'premium',
      spotifyId: '21kjx4nrep4cwzkiuwbzj5l4y'
    },
    signInWithCustomToken: vi.fn(),
    user: { uid: 'spotify_21kjx4nrep4cwzkiuwbzj5l4y' }
  })
}));

vi.mock('@/features/console/hooks/use-playlists', () => ({
  useCreatePlaylistMutation: () => ({ isPending: false, mutateAsync: vi.fn() }),
  useDeletePlaylistMutation: () => ({ isPending: false, mutateAsync: vi.fn() }),
  usePlaylists: () => ({
    error: null,
    isLoading: false,
    playlists: [samplePlaylist]
  }),
  useSpotifyUserPlaylists: () => ({
    data: { playlists: [] },
    error: null,
    isError: false,
    isLoading: false,
    refetch: vi.fn()
  })
}));

vi.mock('@/features/history/hooks/use-runs', () => ({
  useDeleteRunMutation: () => ({ isPending: false, mutateAsync: vi.fn() }),
  useGlobalRuns: () => ({
    activeRuns: [],
    error: null,
    isLoading: false,
    runs: []
  }),
  usePlaylistRuns: () => ({
    activeRun: null,
    error: null,
    isLoading: false,
    runs: []
  })
}));

vi.mock('@/features/overview/hooks/use-playlist-overview', () => ({
  useApplyCurationMutation: () => ({ isPending: false, mutateAsync: vi.fn() }),
  usePlaylistOverview: () => ({
    data: undefined,
    error: null,
    isError: false,
    isFetching: false,
    isLoading: false,
    refetch: vi.fn()
  }),
  useQuickCleanupMutation: () => ({ isPending: false, mutateAsync: vi.fn() }),
  useSimulateCurationMutation: () => ({ isPending: false, mutateAsync: vi.fn() })
}));

vi.mock('@/features/studio/hooks/use-studio', () => ({
  useAddBlacklistMutation: () => ({ isPending: false, mutateAsync: vi.fn() }),
  useBlacklist: () => ({ entries: [], error: null, isLoading: false }),
  useRemoveBlacklistMutation: () => ({ isPending: false, mutateAsync: vi.fn() }),
  useSpotifySearch: () => ({ data: { results: [] }, isError: false, isLoading: false }),
  useSuggestArtistsMutation: () => ({ isPending: false, mutateAsync: vi.fn() }),
  useUpdatePlaylistMutation: () => ({ isPending: false, mutateAsync: vi.fn() })
}));

function renderShell(initialEntry: string) {
  const queryClient = new QueryClient();
  return render(
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <TooltipProvider>
          <MemoryRouter initialEntries={[initialEntry]}>
            <Routes>
              <Route element={<AppShell />} path="/">
                <Route element={<PlaylistWorkspacePage />} path="playlist/:playlistDocId" />
              </Route>
            </Routes>
          </MemoryRouter>
        </TooltipProvider>
      </ThemeProvider>
    </QueryClientProvider>
  );
}

describe('AppShell & PlaylistWorkspacePage', () => {
  it('renders sidebar playlists, decoded title, and 3 studio tabs', () => {
    renderShell('/playlist/spotify_playlist_37i9dQZF1DXcBWIGoYBM5M');

    expect(screen.getAllByText('Instrumental Prog & Math').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByRole('link', { name: /Dashboard/i })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /Overview/i })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /Studio/i })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /History/i })).toBeInTheDocument();
  });

  it('opens the Command Palette with Cmd+K / Ctrl+K', () => {
    renderShell('/playlist/spotify_playlist_37i9dQZF1DXcBWIGoYBM5M');

    fireEvent.keyDown(window, { ctrlKey: true, key: 'k' });
    expect(
      screen.getByPlaceholderText(/Search playlists, tabs, or console actions/i)
    ).toBeInTheDocument();
  });
});
