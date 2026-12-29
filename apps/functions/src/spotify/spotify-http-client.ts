import * as logger from 'firebase-functions/logger';
import { z } from 'zod';

import { SpotifyApiError } from './spotify-errors.js';

const SPOTIFY_API_BASE_URL = 'https://api.spotify.com/v1';

export interface SpotifyHttpClientOptions {
  fetchImpl?: typeof fetch;
  maxRetries?: number;
  maxTokens?: number;
  refillRatePerSecond?: number;
  sleep?: (ms: number) => Promise<void>;
}

export interface TokenProvider {
  forceRefresh: () => Promise<string>;
  getAccessToken: () => Promise<string>;
}

const defaultSleep = (ms: number): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, ms));

class TokenBucket {
  private lastRefillAt: number;
  private tokens: number;

  constructor(
    private readonly maxTokens: number,
    private readonly refillRatePerSecond: number,
    private readonly sleep: (ms: number) => Promise<void>
  ) {
    this.tokens = maxTokens;
    this.lastRefillAt = Date.now();
  }

  public async acquire(): Promise<void> {
    this.refill();

    if (this.tokens >= 1) {
      this.tokens -= 1;
      return;
    }

    const deficit = 1 - this.tokens;
    const waitMs = Math.ceil((deficit / this.refillRatePerSecond) * 1000);
    await this.sleep(waitMs);
    this.refill();
    this.tokens = Math.max(0, this.tokens - 1);
  }

  private refill(): void {
    const now = Date.now();
    const elapsedSeconds = Math.max(0, (now - this.lastRefillAt) / 1000);
    if (elapsedSeconds > 0) {
      this.tokens = Math.min(
        this.maxTokens,
        this.tokens + elapsedSeconds * this.refillRatePerSecond
      );
      this.lastRefillAt = now;
    }
  }
}

export class SpotifyHttpClient {
  private readonly bucket: TokenBucket;
  private readonly fetchImpl: typeof fetch;
  private readonly maxRetries: number;
  private readonly sleep: (ms: number) => Promise<void>;

  constructor(
    private readonly tokenProvider: TokenProvider,
    options: SpotifyHttpClientOptions = {}
  ) {
    this.fetchImpl = options.fetchImpl ?? fetch;
    this.maxRetries = options.maxRetries ?? 3;
    this.sleep = options.sleep ?? defaultSleep;
    this.bucket = new TokenBucket(
      options.maxTokens ?? 8,
      options.refillRatePerSecond ?? 5,
      this.sleep
    );
  }

  public async request<T>(
    path: string,
    options: {
      body?: unknown;
      method?: 'DELETE' | 'GET' | 'POST' | 'PUT';
      schema: z.ZodType<T>;
    }
  ): Promise<T> {
    const method = options.method ?? 'GET';
    const url = path.startsWith('http') ? path : `${SPOTIFY_API_BASE_URL}${path}`;
    let refreshedAfterUnauthorized = false;

    for (let attempt = 0; attempt <= this.maxRetries; attempt++) {
      await this.bucket.acquire();
      const accessToken = await this.tokenProvider.getAccessToken();

      const headers: Record<string, string> = {
        Authorization: `Bearer ${accessToken}`
      };

      let serializedBody: string | undefined;
      if (options.body !== undefined) {
        headers['Content-Type'] = 'application/json';
        serializedBody = JSON.stringify(options.body);
      }

      const response = await this.fetchImpl(url, {
        body: serializedBody,
        headers,
        method
      });

      if (response.ok) {
        const text = await response.text();
        const json: unknown = text ? JSON.parse(text) : {};
        return options.schema.parse(json);
      }

      const bodyText = await response.text();
      const retryAfter = parseRetryAfter(response.headers.get('retry-after'));

      if (response.status === 401 && !refreshedAfterUnauthorized) {
        refreshedAfterUnauthorized = true;
        logger.warn('Spotify API returned 401. Forcing access token refresh.');
        await this.tokenProvider.forceRefresh();
        continue;
      }

      if (response.status === 429 && attempt < this.maxRetries) {
        const waitSeconds = Math.min(retryAfter ?? 2, 60);
        logger.warn(
          `Spotify API rate limit (429) on ${method} ${path}. Retrying in ${waitSeconds}s.`
        );
        await this.sleep(waitSeconds * 1000);
        continue;
      }

      if (response.status >= 500 && response.status < 600 && attempt < this.maxRetries) {
        const baseWait = Math.min(Math.pow(2, attempt) * 500, 8000);
        const jitter = Math.floor(Math.random() * 150);
        logger.warn(
          `Spotify API server error (${response.status}) on ${method} ${path}. Retrying in ${baseWait + jitter}ms.`
        );
        await this.sleep(baseWait + jitter);
        continue;
      }

      throw new SpotifyApiError(
        response.status,
        `Spotify API ${method} ${path} failed (${response.status}): ${bodyText || response.statusText}`,
        retryAfter,
        bodyText
      );
    }

    throw new SpotifyApiError(500, `Spotify API ${method} ${path} exhausted retries.`);
  }
}

function parseRetryAfter(headerValue: null | string): number | undefined {
  if (!headerValue) return undefined;
  const parsed = Number.parseInt(headerValue, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : undefined;
}
