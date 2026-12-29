import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import App from './App.tsx';

describe('App smoke test', () => {
  it('renders Sonic Console heading', () => {
    render(<App />);
    expect(screen.getByText(/Sonic Console/i)).toBeInTheDocument();
  });
});
