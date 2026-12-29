import { SpotifyApiError } from './spotify-errors.js';
import { SpotifyTokenResponse, SpotifyTokenResponseSchema } from './spotify-schemas.js';

const SPOTIFY_TOKEN_URL = 'https://accounts.spotify.com/api/token';

export interface ExchangePkceCodeParams {
  clientId: string;
  code: string;
  codeVerifier: string;
  fetchImpl?: typeof fetch;
  redirectUri: string;
}

export interface RefreshPkceTokenParams {
  clientId: string;
  fetchImpl?: typeof fetch;
  refreshToken: string;
}

export async function exchangePkceCode(
  params: ExchangePkceCodeParams
): Promise<SpotifyTokenResponse> {
  const form = new URLSearchParams({
    client_id: params.clientId,
    code: params.code,
    code_verifier: params.codeVerifier,
    grant_type: 'authorization_code',
    redirect_uri: params.redirectUri
  });

  return postTokenRequest(form, params.fetchImpl ?? fetch);
}

export async function refreshPkceToken(
  params: RefreshPkceTokenParams
): Promise<SpotifyTokenResponse> {
  const form = new URLSearchParams({
    client_id: params.clientId,
    grant_type: 'refresh_token',
    refresh_token: params.refreshToken
  });

  return postTokenRequest(form, params.fetchImpl ?? fetch);
}

async function postTokenRequest(
  params: URLSearchParams,
  fetchImpl: typeof fetch
): Promise<SpotifyTokenResponse> {
  const response = await fetchImpl(SPOTIFY_TOKEN_URL, {
    body: params.toString(),
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded'
    },
    method: 'POST'
  });

  const bodyText = await response.text();
  if (!response.ok) {
    throw new SpotifyApiError(
      response.status,
      `Spotify token request failed (${response.status}): ${bodyText || response.statusText}`,
      undefined,
      bodyText
    );
  }

  return SpotifyTokenResponseSchema.parse(JSON.parse(bodyText));
}
