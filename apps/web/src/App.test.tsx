import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import App from '@/App';

vi.mock('@/features/auth/AuthContext', () => ({
  AuthProvider: ({ children }: { children: React.ReactNode }) => <>{children}</>
}));

vi.mock('@/features/auth/use-auth', () => ({
  useAuth: () => ({
    isLoading: false,
    logout: vi.fn(),
    profile: null,
    signInWithCustomToken: vi.fn(),
    user: null
  })
}));

describe('App routing smoke test', () => {
  it('redirects unauthenticated users to Sonic Console Spotify sign-in', () => {
    render(<App />);
    expect(screen.getByRole('button', { name: /Continue with Spotify/i })).toBeInTheDocument();
  });
});
