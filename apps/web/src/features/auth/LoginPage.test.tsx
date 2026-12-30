import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { ThemeProvider } from '@/app/ThemeProvider';
import { LoginPage } from '@/features/auth/LoginPage';

describe('LoginPage', () => {
  it('renders single-click Spotify sign-in without Google sign-in', () => {
    render(
      <ThemeProvider>
        <LoginPage />
      </ThemeProvider>
    );

    expect(screen.getByRole('button', { name: /Continue with Spotify/i })).toBeInTheDocument();
    expect(screen.queryByText(/Google/i)).not.toBeInTheDocument();
    expect(screen.getByText(/Personal Sonic Console/i)).toBeInTheDocument();
  });
});
