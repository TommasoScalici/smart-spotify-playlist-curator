import { setGlobalOptions } from 'firebase-functions/v2';
import { existsSync } from 'node:fs';
import { isAbsolute, resolve } from 'node:path';

const isLocalDevelopment = !process.env.FUNCTION_TARGET && !process.env.K_SERVICE;
if (isLocalDevelopment) {
  const rootEnvPath = resolve(process.cwd(), '../../.env');
  const cwdEnvPath = resolve(process.cwd(), '.env');
  const envPath = existsSync(rootEnvPath) ? rootEnvPath : cwdEnvPath;

  if (existsSync(envPath) && typeof process.loadEnvFile === 'function') {
    process.loadEnvFile(envPath);
  }

  const creds = process.env.GOOGLE_APPLICATION_CREDENTIALS;
  if (creds && !isAbsolute(creds)) {
    const resolvedCreds = resolve(process.cwd(), '../../', creds);
    if (existsSync(resolvedCreds)) {
      process.env.GOOGLE_APPLICATION_CREDENTIALS = resolvedCreds;
    }
  }
}

setGlobalOptions({ maxInstances: 10, region: 'us-central1' });

export { authenticateWithSpotify } from './auth/authenticate-with-spotify.js';
export {
  applyCuration,
  getPlaylistOverview,
  quickCleanup,
  simulateCuration,
  suggestReferenceArtists
} from './rpc/curation-rpc.js';
export { getTrackDetails, getUserPlaylists, searchSpotify } from './rpc/spotify-rpc.js';
