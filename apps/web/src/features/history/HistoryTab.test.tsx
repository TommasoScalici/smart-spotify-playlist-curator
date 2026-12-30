import { type ActivityRun } from '@smart-spotify-curator/shared';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { HistoryTab } from '@/features/history/HistoryTab';

const { mockDeleteRun } = vi.hoisted(() => ({
  mockDeleteRun: vi.fn()
}));

vi.mock('@/features/history/hooks/use-runs', () => ({
  useDeleteRunMutation: () => ({
    isPending: false,
    mutateAsync: mockDeleteRun
  })
}));

const sampleRuns: ActivityRun[] = [
  {
    completedAt: new Date().toISOString(),
    createdAt: new Date().toISOString(),
    diff: {
      added: [
        {
          artist: 'Plini',
          decisionConfidence: 0.94,
          name: 'Selenium Forest',
          reason: 'ai_suggestion',
          reasoning: 'Atmospheric instrumental guitar phrasing.',
          uri: 'spotify:track:4444444444444444444444'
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
    id: 'run-completed-1',
    kind: 'curation',
    playlistId: 'spotify:playlist:37i9dQZF1DXcBWIGoYBM5M',
    playlistName: 'Instrumental Prog',
    progress: 100,
    state: 'completed',
    step: 'Curation completed'
  }
];

describe('HistoryTab', () => {
  it('renders run summary, expands DiffViewer with AI reasoning, and deletes run log', async () => {
    mockDeleteRun.mockResolvedValue(undefined);

    render(<HistoryTab error={null} isLoading={false} runs={sampleRuns} />);

    expect(screen.getByText('Curation completed')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /View Diff/i }));

    expect(screen.getByText('Selenium Forest')).toBeInTheDocument();
    expect(screen.getByText(/Atmospheric instrumental guitar phrasing/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Delete run log/i }));
    fireEvent.click(screen.getByRole('button', { name: /^Delete$/i }));

    expect(mockDeleteRun).toHaveBeenCalledWith('run-completed-1');
  });
});
