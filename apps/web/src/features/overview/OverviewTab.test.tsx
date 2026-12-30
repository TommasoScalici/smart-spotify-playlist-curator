import { PlaylistConfigSchema } from '@smart-spotify-curator/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { OverviewTab } from '@/features/overview/OverviewTab';

const { mockQuickCleanup, mockRefetch } = vi.hoisted(() => ({
  mockQuickCleanup: vi.fn(),
  mockRefetch: vi.fn()
}));

const samplePlaylist = PlaylistConfigSchema.parse({
  curationRules: { maxTracksPerArtist: 2 },
  id: 'spotify:playlist:37i9dQZF1DXcBWIGoYBM5M',
  name: 'Instrumental Prog',
  settings: { targetTotalTracks: 50 }
});

vi.mock('@/features/overview/hooks/use-playlist-overview', () => ({
  usePlaylistOverview: () => ({
    data: {
      averageTrackAgeDays: 24,
      duplicateCount: 3,
      expiredCount: 2,
      expiringSoonCount: 4,
      followers: 12,
      lastUpdated: new Date().toISOString(),
      name: 'Instrumental Prog',
      playlistId: 'spotify:playlist:37i9dQZF1DXcBWIGoYBM5M',
      targetTracks: 50,
      topArtists: [
        { artist: 'Animals as Leaders', count: 4 },
        { artist: 'Polyphia', count: 2 }
      ],
      totalTracks: 48,
      uniqueArtistsCount: 28,
      vipPresentCount: 2,
      vipTotalCount: 2
    },
    error: null,
    isError: false,
    isFetching: false,
    isLoading: false,
    refetch: mockRefetch
  }),
  useQuickCleanupMutation: () => ({
    isPending: false,
    mutateAsync: mockQuickCleanup
  })
}));

describe('OverviewTab', () => {
  it('renders KPIs, highlights over-cap artists, shows active run progress, and fires simulate', () => {
    const onSimulate = vi.fn();
    const queryClient = new QueryClient();

    render(
      <QueryClientProvider client={queryClient}>
        <OverviewTab
          activeRun={{
            createdAt: new Date().toISOString(),
            id: 'run-1',
            kind: 'curation',
            playlistId: samplePlaylist.id,
            playlistName: samplePlaylist.name,
            progress: 65,
            state: 'running',
            step: 'Matching AI candidates on Spotify...'
          }}
          isSimulating={false}
          onOpenStudio={vi.fn()}
          onSimulate={onSimulate}
          playlist={samplePlaylist}
        />
      </QueryClientProvider>
    );

    expect(screen.getByText('48')).toBeInTheDocument();
    expect(screen.getByText(/4 expiring in 7d/i)).toBeInTheDocument();
    expect(screen.getByText(/3 dupes/i)).toBeInTheDocument();
    expect(screen.getByText(/4 \(over cap\)/i)).toBeInTheDocument();
    expect(screen.getByText(/Matching AI candidates on Spotify/i)).toBeInTheDocument();
    expect(screen.getByText('65%')).toBeInTheDocument();

    const simulateBtn = screen.getByRole('button', { name: /Simulate Curation/i });
    expect(simulateBtn).toBeDisabled();
  });

  it('calls onSimulate when idle', () => {
    const onSimulate = vi.fn();
    const queryClient = new QueryClient();

    render(
      <QueryClientProvider client={queryClient}>
        <OverviewTab
          activeRun={null}
          isSimulating={false}
          onOpenStudio={vi.fn()}
          onSimulate={onSimulate}
          playlist={samplePlaylist}
        />
      </QueryClientProvider>
    );

    fireEvent.click(screen.getByRole('button', { name: /Simulate Curation/i }));
    expect(onSimulate).toHaveBeenCalledTimes(1);
  });
});
