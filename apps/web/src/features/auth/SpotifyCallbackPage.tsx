import { AlertCircle, AudioWaveform, Loader2 } from 'lucide-react';
import * as React from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';

import { Button } from '@/design/ui/button';
import { Card, CardContent } from '@/design/ui/card';
import { consumePkceSession, getSpotifyRedirectUri } from '@/features/auth/pkce';
import { useAuth } from '@/features/auth/use-auth';
import { rpcClient } from '@/lib/rpc-client';

export function SpotifyCallbackPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { signInWithCustomToken } = useAuth();
  const hasRunRef = React.useRef(false);
  const [errorMessage, setErrorMessage] = React.useState<null | string>(null);

  React.useEffect(() => {
    if (hasRunRef.current) return;
    hasRunRef.current = true;

    const oauthError = searchParams.get('error');
    const code = searchParams.get('code');
    const state = searchParams.get('state');

    const finishAuth = async () => {
      if (oauthError) {
        throw new Error(`Spotify authorization cancelled: ${oauthError}`);
      }

      const { codeVerifier } = consumePkceSession(state);

      if (!code) {
        throw new Error('Missing authorization code from Spotify.');
      }

      const response = await rpcClient.authenticateWithSpotify({
        code,
        codeVerifier,
        redirectUri: getSpotifyRedirectUri()
      });

      await signInWithCustomToken(response.customToken, response.profile);
      toast.success(`Signed in as ${response.profile.displayName ?? response.profile.spotifyId}`);
      navigate('/', { replace: true });
    };

    void finishAuth().catch((err: unknown) => {
      const message = err instanceof Error ? err.message : 'Spotify authentication failed.';
      setErrorMessage(message);
    });
  }, [navigate, searchParams, signInWithCustomToken]);

  return (
    <main className="bg-background flex min-h-screen items-center justify-center px-4">
      <Card className="border-border/80 bg-card/85 w-full max-w-md backdrop-blur-xl">
        <CardContent className="space-y-5 p-7 text-center">
          {errorMessage ? (
            <>
              <div className="bg-destructive/15 text-destructive mx-auto flex h-11 w-11 items-center justify-center rounded-full">
                <AlertCircle className="h-5 w-5" />
              </div>
              <div className="space-y-1.5">
                <h1 className="text-foreground text-lg font-semibold">Authentication Failed</h1>
                <p className="text-muted-foreground text-sm" role="alert">
                  {errorMessage}
                </p>
              </div>
              <Button asChild className="w-full" variant="outline">
                <Link to="/login">Back to Sign In</Link>
              </Button>
            </>
          ) : (
            <>
              <div className="bg-primary/15 text-primary mx-auto flex h-11 w-11 items-center justify-center rounded-full">
                <AudioWaveform className="h-5 w-5" />
              </div>
              <div className="space-y-1.5">
                <h1 className="text-foreground text-lg font-semibold">Signing you in...</h1>
                <p className="text-muted-foreground text-sm">
                  Verifying PKCE session and allowlist access.
                </p>
              </div>
              <div className="flex justify-center pt-1">
                <Loader2 className="text-primary h-5 w-5 animate-spin" />
              </div>
            </>
          )}
        </CardContent>
      </Card>
    </main>
  );
}
