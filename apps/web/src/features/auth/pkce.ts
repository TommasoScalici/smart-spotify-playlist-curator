const PKCE_VERIFIER_KEY = 'sonic_pkce_verifier';
const PKCE_STATE_KEY = 'sonic_pkce_state';

const PKCE_CHARSET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-._~';

export const SPOTIFY_SCOPES = [
  'playlist-read-private',
  'playlist-read-collaborative',
  'playlist-modify-public',
  'playlist-modify-private',
  'user-read-private',
  'user-read-email'
] as const;

export async function buildSpotifyAuthorizeUrl(
  clientId = import.meta.env.VITE_SPOTIFY_CLIENT_ID
): Promise<string> {
  if (!clientId) {
    throw new Error('Spotify Client ID is not configured (VITE_SPOTIFY_CLIENT_ID).');
  }

  const codeVerifier = generateCodeVerifier(64);
  const codeChallenge = await generateCodeChallenge(codeVerifier);
  const csrfNonce = generateCsrfNonce();

  sessionStorage.setItem(PKCE_VERIFIER_KEY, codeVerifier);
  sessionStorage.setItem(PKCE_STATE_KEY, csrfNonce);

  const params = new URLSearchParams({
    client_id: clientId,
    code_challenge: codeChallenge,
    code_challenge_method: 'S256',
    redirect_uri: getSpotifyRedirectUri(),
    response_type: 'code',
    scope: SPOTIFY_SCOPES.join(' '),
    state: csrfNonce
  });

  return `https://accounts.spotify.com/authorize?${params.toString()}`;
}

export function consumePkceSession(returnedState: null | string): { codeVerifier: string } {
  const storedState = sessionStorage.getItem(PKCE_STATE_KEY);
  const codeVerifier = sessionStorage.getItem(PKCE_VERIFIER_KEY);

  sessionStorage.removeItem(PKCE_STATE_KEY);
  sessionStorage.removeItem(PKCE_VERIFIER_KEY);

  if (!returnedState || !storedState || !codeVerifier) {
    throw new Error('Missing PKCE session state. Please restart Spotify sign-in.');
  }

  if (returnedState !== storedState) {
    throw new Error('OAuth state mismatch (CSRF check failed). Please sign in again.');
  }

  return { codeVerifier };
}

export async function generateCodeChallenge(verifier: string): Promise<string> {
  const data = new TextEncoder().encode(verifier);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return toBase64Url(new Uint8Array(digest));
}

export function generateCodeVerifier(length = 64): string {
  if (length < 43 || length > 128) {
    throw new Error('PKCE code verifier length must be between 43 and 128.');
  }
  const randomBytes = new Uint8Array(length);
  crypto.getRandomValues(randomBytes);

  let verifier = '';
  for (const byte of randomBytes) {
    verifier += PKCE_CHARSET[byte % PKCE_CHARSET.length];
  }
  return verifier;
}

export function generateCsrfNonce(): string {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return toBase64Url(bytes);
}

export function getSpotifyRedirectUri(): string {
  const { hostname, origin } = window.location;
  const isLocalHost = hostname === '127.0.0.1' || hostname === 'localhost';
  if (isLocalHost && import.meta.env.VITE_SPOTIFY_REDIRECT_URI) {
    return import.meta.env.VITE_SPOTIFY_REDIRECT_URI;
  }
  return `${origin}/callback`;
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}
