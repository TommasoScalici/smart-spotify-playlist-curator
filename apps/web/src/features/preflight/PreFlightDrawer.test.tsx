import { type CurationEstimate } from '@smart-spotify-curator/shared';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { PreFlightDrawer } from '@/features/preflight/PreFlightDrawer';

const sampleEstimate: CurationEstimate = {
  breakdown: {
    aiAdded: 2,
    artistLimit: 0,
    duplicates: 1,
    expired: 0,
    sizeLimit: 0,
    unsupportedFormat: 0,
    vipReadded: 0
  },
  diff: {
    added: [
      {
        artist: 'Plini',
        decisionConfidence: 0.92,
        name: 'Electric Sunrise',
        reason: 'ai_suggestion',
        reasoning: 'Fits instrumental prog guitar brief with zero vocals.',
        uri: 'spotify:track:1111111111111111111111'
      },
      {
        artist: 'Intervals',
        decisionConfidence: 0.85,
        name: 'Touch and Go',
        reason: 'ai_suggestion',
        reasoning: 'High-energy melodic instrumental match.',
        uri: 'spotify:track:2222222222222222222222'
      }
    ],
    keptMandatory: [],
    removed: [
      {
        artist: 'Test Artist',
        name: 'Old Dupe',
        reason: 'duplicate',
        uri: 'spotify:track:3333333333333333333333'
      }
    ],
    stats: {
      current: 49,
      estimatedSpotifyWrites: 3,
      final: 50,
      target: 50
    }
  },
  expiresAt: new Date(Date.now() + 3600_000).toISOString(),
  hasEpisodes: false,
  hasLocalTracks: false,
  planId: 'plan-123',
  playlistId: 'spotify:playlist:37i9dQZF1DXcBWIGoYBM5M',
  reorderMode: 'smart_diff',
  warnings: []
};

describe('PreFlightDrawer', () => {
  it('renders AI reasoning, Decision 2 confidence, and submits exclude/ban choices', async () => {
    const onApply = vi.fn().mockResolvedValue(undefined);

    render(
      <PreFlightDrawer
        estimate={sampleEstimate}
        isApplying={false}
        onApply={onApply}
        onOpenChange={vi.fn()}
        open={true}
        playlistName="Instrumental Prog"
      />
    );

    expect(
      screen.getByText(/Fits instrumental prog guitar brief with zero vocals/i)
    ).toBeInTheDocument();
    expect(screen.getByText(/Decision 92%/i)).toBeInTheDocument();

    const excludeButtons = screen.getAllByRole('button', { name: /^Exclude$/i });
    const banButtons = screen.getAllByRole('button', { name: /Never Suggest/i });

    fireEvent.click(excludeButtons[0]);
    fireEvent.click(banButtons[1]);

    expect(screen.getByText(/1 excluded · 1 banned/i)).toBeInTheDocument();
    expect(screen.getByText(/49 → 48/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Confirm & Apply/i }));

    expect(onApply).toHaveBeenCalledWith({
      bannedAiTrackUris: ['spotify:track:2222222222222222222222'],
      excludedAiTrackUris: ['spotify:track:1111111111111111111111'],
      planId: 'plan-123',
      playlistId: 'spotify:playlist:37i9dQZF1DXcBWIGoYBM5M'
    });
  });
});
