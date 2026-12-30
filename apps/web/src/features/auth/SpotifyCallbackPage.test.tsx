import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { buildSpotifyAuthorizeUrl } from '@/features/auth/pkce';
import { SpotifyCallbackPage } from '@/features/auth/SpotifyCallbackPage';

const { mockAuthenticateWithSpotify, mockSignInWithCustomToken } = vi.hoisted(() => ({
  mockAuthenticateWithSpotify: vi.fn(),
  mockSignInWithCustomToken: vi.fn()
}));

vi.mock('@/lib/rpc-client', () => ({
  rpcClient: {
    authenticateWithSpotify: mockAuthenticateWithSpotify
  }
}));

vi.mock('@/features/auth/use-auth', () => ({
  useAuth: () => ({
    isLoading: false,
    logout: vi.fn(),
    profile: null,
    signInWithCustomToken: mockSignInWithCustomToken,
    user: null
  })
}));

describe('SpotifyCallbackPage', () => {
  beforeEach(() => {
    sessionStorage.clear();
    mockAuthenticateWithSpotify.mockReset();
    mockSignInWithCustomToken.mockReset();
  });

  it('rejects mismatched CSRF state without calling backend', async () => {
    await buildSpotifyAuthorizeUrl('test-client-id');

    render(
      <MemoryRouter initialEntries={['/callback?code=abc&state=wrong-state']}>
        <Routes>
          <Route element={<SpotifyCallbackPage />} path="/callback" />
        </Routes>
      </MemoryRouter>
    );

    expect(await screen.findByRole('alert')).toHaveTextContent(/CSRF check failed/i);
    expect(mockAuthenticateWithSpotify).not.toHaveBeenCalled();
  });

  it('surfaces Spotify error query parameter cleanly', async () => {
    render(
      <MemoryRouter initialEntries={['/callback?error=access_denied']}>
        <Routes>
          <Route element={<SpotifyCallbackPage />} path="/callback" />
        </Routes>
      </MemoryRouter>
    );

    expect(await screen.findByRole('alert')).toHaveTextContent(/access_denied/i);
    expect(mockAuthenticateWithSpotify).not.toHaveBeenCalled();
  });

  it('exchanges valid PKCE code and signs into Firebase with Custom Token', async () => {
    const authUrl = await buildSpotifyAuthorizeUrl('test-client-id');
    const state = new URL(authUrl).searchParams.get('state');

    mockAuthenticateWithSpotify.mockResolvedValue({
      customToken: 'firebase-custom-token',
      profile: {
        avatarUrl: null,
        displayName: 'Tommaso',
        email: 'tommaso@example.com',
        lastLoginAt: new Date().toISOString(),
        product: 'premium',
        spotifyId: '21kjx4nrep4cwzkiuwbzj5l4y'
      },
      uid: 'spotify_21kjx4nrep4cwzkiuwbzj5l4y'
    });
    mockSignInWithCustomToken.mockResolvedValue(undefined);

    render(
      <MemoryRouter initialEntries={[`/callback?code=valid-code&state=${state}`]}>
        <Routes>
          <Route element={<SpotifyCallbackPage />} path="/callback" />
          <Route element={<div>Console Home</div>} path="/" />
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(mockAuthenticateWithSpotify).toHaveBeenCalledWith(
        expect.objectContaining({
          code: 'valid-code'
        })
      );
      expect(mockSignInWithCustomToken).toHaveBeenCalledWith(
        'firebase-custom-token',
        expect.objectContaining({ spotifyId: '21kjx4nrep4cwzkiuwbzj5l4y' })
      );
    });

    expect(await screen.findByText('Console Home')).toBeInTheDocument();
  });
});
