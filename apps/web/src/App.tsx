import { Loader2 } from 'lucide-react';
import * as React from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';

import { AppProviders } from '@/app/AppProviders';
import { LoginPage } from '@/features/auth/LoginPage';
import { SpotifyCallbackPage } from '@/features/auth/SpotifyCallbackPage';
import { useAuth } from '@/features/auth/use-auth';
import { AppShell } from '@/features/console/AppShell';
import { EmptyWorkspacePage } from '@/features/console/EmptyWorkspacePage';
import { PlaylistWorkspacePage } from '@/features/console/PlaylistWorkspacePage';

export default function App() {
  return (
    <AppProviders>
      <Routes>
        <Route
          element={
            <RedirectIfAuthenticated>
              <LoginPage />
            </RedirectIfAuthenticated>
          }
          path="/login"
        />
        <Route element={<SpotifyCallbackPage />} path="/callback" />
        <Route
          element={
            <RequireAuth>
              <AppShell />
            </RequireAuth>
          }
          path="/"
        >
          <Route element={<EmptyWorkspacePage />} index />
          <Route element={<PlaylistWorkspacePage />} path="playlist/:playlistDocId" />
        </Route>
        <Route element={<Navigate replace to="/" />} path="*" />
      </Routes>
    </AppProviders>
  );
}

function AuthLoadingScreen() {
  return (
    <main className="bg-background text-muted-foreground flex min-h-screen items-center justify-center">
      <Loader2 className="text-primary h-6 w-6 animate-spin" />
    </main>
  );
}

function RedirectIfAuthenticated({ children }: { children: React.ReactNode }) {
  const { isLoading, user } = useAuth();
  if (isLoading) return <AuthLoadingScreen />;
  if (user) return <Navigate replace to="/" />;
  return <>{children}</>;
}

function RequireAuth({ children }: { children: React.ReactNode }) {
  const { isLoading, user } = useAuth();
  if (isLoading) return <AuthLoadingScreen />;
  if (!user) return <Navigate replace to="/login" />;
  return <>{children}</>;
}
