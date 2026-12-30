import {
  type ActivityRun,
  type CurationEstimate,
  type PlaylistConfig,
  PlaylistConfigSchema
} from '@smart-spotify-curator/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { DashboardPage } from '@/features/dashboard/DashboardPage';

const { mockOpenAddPlaylist, mockSimulateCuration } = vi.hoisted(() => ({
  mockOpenAddPlaylist: vi.fn(),
  mockSimulateCuration: vi.fn()
}));

let mockPlaylists: PlaylistConfig[] = [];
let mockRuns: ActivityRun[] = [];

vi.mock('@/features/console/use-console-shell', () => ({
  useConsoleShell: () => ({
    activePlaylist: null,
    isAddPlaylistOpen: false,
    isCommandPaletteOpen: false,
    isLoadingPlaylists: false,
    isSidebarCollapsed: false,
    openAddPlaylist: mockOpenAddPlaylist,
    playlists: mockPlaylists,
    setAddPlaylistOpen: vi.fn(),
    setCommandPaletteOpen: vi.fn(),
    toggleSidebar: vi.fn()
  })
}));

vi.mock('@/features/history/hooks/use-runs', () => ({
  useGlobalRuns: () => ({
    activeRuns: [],
    error: null,
    isLoading: false,
    runs: mockRuns
  })
}));

vi.mock('@/lib/rpc-client', () => ({
  rpcClient: {
    applyCuration: vi.fn(),
    simulateCuration: mockSimulateCuration
  }
}));

const samplePlaylist = PlaylistConfigSchema.parse({
  id: 'spotify:playlist:37i9dQZF1DXcBWIGoYBM5M',
  lastCuratedAt: null,
  name: 'Instrumental Prog',
  settings: { targetTotalTracks: 50 }
});

const sampleEstimate: CurationEstimate = {
  breakdown: {
    aiAdded: 1,
    artistLimit: 0,
    duplicates: 0,
    expired: 0,
    sizeLimit: 0,
    unsupportedFormat: 0,
    vipReadded: 0
  },
  diff: {
    added: [
      {
        artist: 'Plini',
        decisionConfidence: 0.91,
        name: 'Electric Sunrise',
        reason: 'ai_suggestion',
        reasoning: 'Fits instrumental prog vibe.',
        uri: 'spotify:track:1111111111111111111111'
      }
    ],
    keptMandatory: [],
    removed: [],
    stats: {
      current: 49,
      estimatedSpotifyWrites: 1,
      final: 50,
      target: 50
    }
  },
  expiresAt: new Date(Date.now() + 3600_000).toISOString(),
  hasEpisodes: false,
  hasLocalTracks: false,
  planId: 'plan-dash-1',
  playlistId: samplePlaylist.id,
  reorderMode: 'smart_diff',
  warnings: []
};

function renderDashboard() {
  const queryClient = new QueryClient();
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <DashboardPage />
      </MemoryRouter>
    </QueryClientProvider>
  );
}

describe('DashboardPage', () => {
  beforeEach(() => {
    mockPlaylists = [];
    mockRuns = [];
    mockOpenAddPlaylist.mockReset();
    mockSimulateCuration.mockReset();
  });

  it('renders onboarding empty state when no playlists are managed', () => {
    renderDashboard();

    expect(screen.getByText(/Welcome to Sonic Console/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Add Playlist from Spotify/i }));
    expect(mockOpenAddPlaylist).toHaveBeenCalledTimes(1);
  });

  it('renders fleet KPIs, playlist cards, global activity, and opens PreFlightDrawer on Simulate', async () => {
    mockPlaylists = [samplePlaylist];
    mockRuns = [
      {
        completedAt: new Date().toISOString(),
        createdAt: new Date().toISOString(),
        diff: {
          added: [],
          keptMandatory: [],
          removed: [],
          stats: { current: 50, estimatedSpotifyWrites: 0, final: 50, target: 50 }
        },
        id: 'run-dash-1',
        kind: 'quick_cleanup',
        playlistId: samplePlaylist.id,
        playlistName: samplePlaylist.name,
        progress: 100,
        state: 'completed',
        step: 'Cleanup finished'
      }
    ];
    mockSimulateCuration.mockResolvedValue(sampleEstimate);

    renderDashboard();

    expect(screen.getByText('Command Center')).toBeInTheDocument();
    expect(screen.getByText('50')).toBeInTheDocument();
    expect(screen.getByText('Cleanup finished')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Simulate/i }));

    await waitFor(() => {
      expect(mockSimulateCuration).toHaveBeenCalledWith({ playlistId: samplePlaylist.id });
    });

    expect(await screen.findByText(/Pre-Flight Diff Preview/i)).toBeInTheDocument();
    expect(screen.getByText(/Fits instrumental prog vibe/i)).toBeInTheDocument();
  });
});
