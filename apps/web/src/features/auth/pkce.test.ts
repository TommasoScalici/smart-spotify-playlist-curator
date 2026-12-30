import { beforeEach, describe, expect, it } from 'vitest';

import {
  buildSpotifyAuthorizeUrl,
  consumePkceSession,
  generateCodeChallenge,
  generateCodeVerifier
} from '@/features/auth/pkce';

describe('Spotify PKCE helpers', () => {
  beforeEach(() => {
    sessionStorage.clear();
  });

  it('generates a valid RFC 7636 code verifier', () => {
    const verifier = generateCodeVerifier(64);
    expect(verifier).toHaveLength(64);
    expect(verifier).toMatch(/^[A-Za-z0-9\-._~]+$/);
  });

  it('generates deterministic S256 base64url code challenge without padding', async () => {
    const verifier = 'dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk';
    const challenge = await generateCodeChallenge(verifier);
    expect(challenge).toBe('E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM');
    expect(challenge).not.toContain('=');
  });

  it('builds Spotify authorize URL and consumes PKCE session once', async () => {
    const url = await buildSpotifyAuthorizeUrl('test-client-id');
    const parsed = new URL(url);

    expect(parsed.origin).toBe('https://accounts.spotify.com');
    expect(parsed.searchParams.get('client_id')).toBe('test-client-id');
    expect(parsed.searchParams.get('code_challenge_method')).toBe('S256');

    const state = parsed.searchParams.get('state');
    expect(state).toBeTruthy();

    const session = consumePkceSession(state);
    expect(session.codeVerifier).toHaveLength(64);

    // Consuming a second time must fail
    expect(() => consumePkceSession(state)).toThrow(/Missing PKCE session state/i);
  });

  it('rejects mismatched CSRF state and clears session storage', async () => {
    await buildSpotifyAuthorizeUrl('test-client-id');

    expect(() => consumePkceSession('tampered-state')).toThrow(/CSRF check failed/i);
    expect(sessionStorage.getItem('sonic_pkce_state')).toBeNull();
    expect(sessionStorage.getItem('sonic_pkce_verifier')).toBeNull();
  });
});
