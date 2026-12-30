import { type SpotifyUserProfile } from '@smart-spotify-curator/shared';
import { type User } from 'firebase/auth';
import * as React from 'react';

export interface AuthContextValue {
  isLoading: boolean;
  logout: () => Promise<void>;
  profile: null | SpotifyUserProfile;
  signInWithCustomToken: (token: string, profile: SpotifyUserProfile) => Promise<void>;
  user: null | User;
}

export const AuthContext = React.createContext<AuthContextValue | undefined>(undefined);

export function useAuth(): AuthContextValue {
  const ctx = React.useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return ctx;
}
