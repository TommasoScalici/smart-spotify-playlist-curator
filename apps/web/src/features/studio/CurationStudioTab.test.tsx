import { PlaylistConfigSchema } from '@smart-spotify-curator/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { CurationStudioTab } from '@/features/studio/CurationStudioTab';

const { mockUpdateMutate } = vi.hoisted(() => ({
  mockUpdateMutate: vi.fn()
}));

const samplePlaylist = PlaylistConfigSchema.parse({
  id: 'spotify:playlist:37i9dQZF1DXcBWIGoYBM5M',
  name: 'Instrumental Prog',
  settings: {
    targetTotalTracks: 50,
    vibePrompt: 'Modern progressive guitar instrumentals'
  }
});

vi.mock('@/features/studio/hooks/use-studio', () => ({
  useAddBlacklistMutation: () => ({ isPending: false, mutateAsync: vi.fn() }),
  useBlacklist: () => ({ entries: [], error: null, isLoading: false }),
  useRemoveBlacklistMutation: () => ({ isPending: false, mutateAsync: vi.fn() }),
  useSpotifySearch: () => ({ data: { results: [] }, isError: false, isLoading: false }),
  useSuggestArtistsMutation: () => ({ isPending: false, mutateAsync: vi.fn() }),
  useUpdatePlaylistMutation: () => ({
    isPending: false,
    mutateAsync: mockUpdateMutate
  })
}));

describe('CurationStudioTab', () => {
  it('shows live prompt preview, full shuffle warning, and saves updated config', async () => {
    mockUpdateMutate.mockImplementation(async (cfg) => cfg);
    const queryClient = new QueryClient();

    render(
      <QueryClientProvider client={queryClient}>
        <CurationStudioTab playlist={samplePlaylist} />
      </QueryClientProvider>
    );

    fireEvent.click(screen.getByRole('button', { name: /Live Prompt Preview/i }));
    expect(screen.getByText(/Curate tracks for the Spotify playlist/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Full Shuffle/i }));
    expect(screen.getByRole('note')).toHaveTextContent(/firstSeenAt/i);

    const promptTextarea = screen.getByLabelText(/Custom Vibe Prompt/i);
    fireEvent.change(promptTextarea, { target: { value: 'Updated djent & math rock vibe' } });

    const submitBtn = screen.getByRole('button', { name: /Save Studio Settings/i });
    const form = submitBtn.closest('form');
    expect(form).not.toBeNull();
    fireEvent.submit(form as HTMLFormElement);

    await waitFor(() => {
      expect(mockUpdateMutate).toHaveBeenCalledWith(
        expect.objectContaining({
          curationRules: expect.objectContaining({ reorderMode: 'full_shuffle' }),
          settings: expect.objectContaining({ vibePrompt: 'Updated djent & math rock vibe' })
        })
      );
    });
  });
});
