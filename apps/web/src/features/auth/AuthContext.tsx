import { type SpotifyUserProfile } from '@smart-spotify-curator/shared';
import {
  signInWithCustomToken as firebaseSignInWithCustomToken,
  signOut as firebaseSignOut,
  onAuthStateChanged,
  type User
} from 'firebase/auth';
import * as React from 'react';

import { AuthContext, type AuthContextValue } from '@/features/auth/use-auth';
import { auth } from '@/lib/firebase';
import { getUserProfile } from '@/lib/firestore-client';

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = React.useState<null | User>(null);
  const [profile, setProfile] = React.useState<null | SpotifyUserProfile>(null);
  const [isLoading, setIsLoading] = React.useState(true);

  React.useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (nextUser) => {
      if (!nextUser) {
        setUser(null);
        setProfile(null);
        setIsLoading(false);
        return;
      }

      try {
        const tokenResult = await nextUser.getIdTokenResult();
        if (tokenResult.claims.allowed !== true) {
          await firebaseSignOut(auth);
          setUser(null);
          setProfile(null);
          setIsLoading(false);
          return;
        }

        setUser(nextUser);
        const loadedProfile = await getUserProfile(nextUser.uid).catch(() => null);
        if (loadedProfile) {
          setProfile(loadedProfile);
        }
      } catch {
        setUser(null);
        setProfile(null);
      } finally {
        setIsLoading(false);
      }
    });

    return () => unsubscribe();
  }, []);

  const signInWithCustomToken = React.useCallback(
    async (token: string, nextProfile: SpotifyUserProfile) => {
      setProfile(nextProfile);
      await firebaseSignInWithCustomToken(auth, token);
    },
    []
  );

  const logout = React.useCallback(async () => {
    await firebaseSignOut(auth);
    setUser(null);
    setProfile(null);
  }, []);

  const value = React.useMemo<AuthContextValue>(
    () => ({
      isLoading,
      logout,
      profile,
      signInWithCustomToken,
      user
    }),
    [isLoading, logout, profile, signInWithCustomToken, user]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
