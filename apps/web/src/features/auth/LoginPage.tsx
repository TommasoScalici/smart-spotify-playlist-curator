import { SCHEMA_VERSION } from '@smart-spotify-curator/shared';
import { AudioWaveform, Loader2, Moon, ShieldCheck, Sun } from 'lucide-react';
import * as React from 'react';
import { toast } from 'sonner';

import { useTheme } from '@/app/ThemeProvider';
import { Badge } from '@/design/ui/badge';
import { Button } from '@/design/ui/button';
import { Card, CardContent } from '@/design/ui/card';
import { buildSpotifyAuthorizeUrl } from '@/features/auth/pkce';

export function LoginPage() {
  const { theme, toggleTheme } = useTheme();
  const [isRedirecting, setIsRedirecting] = React.useState(false);
  const [errorMessage, setErrorMessage] = React.useState<null | string>(null);

  const version = typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : SCHEMA_VERSION;

  const handleContinueWithSpotify = async () => {
    setErrorMessage(null);
    setIsRedirecting(true);
    try {
      const authorizeUrl = await buildSpotifyAuthorizeUrl();
      window.location.assign(authorizeUrl);
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Unable to start Spotify authentication.';
      setErrorMessage(message);
      toast.error(message);
      setIsRedirecting(false);
    }
  };

  return (
    <main className="bg-background relative flex min-h-screen flex-col items-center justify-center overflow-hidden px-4 py-12">
      {/* Calibrated radial ambient wash */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse 65% 50% at 50% 0%, var(--ambient-tint), transparent 70%)'
        }}
      />

      <div className="absolute top-4 right-4">
        <Button
          aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
          onClick={toggleTheme}
          size="icon"
          variant="ghost"
        >
          {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
        </Button>
      </div>

      <Card className="border-border/80 bg-card/85 relative z-10 w-full max-w-md backdrop-blur-xl">
        <CardContent className="space-y-6 p-7">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="bg-primary/15 text-primary ring-primary/25 flex h-10 w-10 items-center justify-center rounded-xl ring-1">
                <AudioWaveform className="h-5 w-5" />
              </div>
              <div>
                <p className="text-foreground text-sm font-semibold tracking-tight">
                  Smart Curator
                </p>
                <p className="text-muted-foreground text-xs">Personal Sonic Console</p>
              </div>
            </div>
            <Badge className="font-mono tabular-nums" variant="outline">
              v{version}
            </Badge>
          </div>

          <div className="space-y-2">
            <h1 className="text-foreground text-2xl font-semibold tracking-tight">
              Curate with surgical precision.
            </h1>
            <p className="text-muted-foreground text-sm leading-relaxed">
              Deterministic playlist hygiene, Longest-Increasing-Subsequence diffing, and AI
              discovery verified before a single track moves.
            </p>
          </div>

          {errorMessage && (
            <div
              className="border-destructive/30 bg-destructive/10 text-destructive rounded-lg border px-3.5 py-2.5 text-xs"
              role="alert"
            >
              {errorMessage}
            </div>
          )}

          <Button
            className="h-11 w-full text-sm font-semibold"
            disabled={isRedirecting}
            onClick={handleContinueWithSpotify}
            size="lg"
          >
            {isRedirecting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Connecting to Spotify...
              </>
            ) : (
              'Continue with Spotify'
            )}
          </Button>

          <div className="border-border/60 bg-surface/60 text-muted-foreground flex items-start gap-2 rounded-lg border px-3 py-2.5 text-xs">
            <ShieldCheck className="text-primary mt-0.5 h-4 w-4 shrink-0" />
            <span>
              Protected by OAuth 2.0 PKCE &amp; Personal Tier allowlist. Only authorized Spotify
              accounts can access this console.
            </span>
          </div>
        </CardContent>
      </Card>
    </main>
  );
}
