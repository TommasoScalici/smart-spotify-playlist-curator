export class SpotifyApiError extends Error {
  public readonly body?: string;
  public readonly retryAfterSeconds?: number;
  public readonly status: number;

  public get isNotFound(): boolean {
    return this.status === 404;
  }

  public get isRateLimit(): boolean {
    return this.status === 429;
  }

  public get isRetryableServerError(): boolean {
    return this.status >= 500 && this.status < 600;
  }

  public get isUnauthorized(): boolean {
    return this.status === 401;
  }

  constructor(status: number, message: string, retryAfterSeconds?: number, body?: string) {
    super(message);
    this.name = 'SpotifyApiError';
    this.status = status;
    this.retryAfterSeconds = retryAfterSeconds;
    this.body = body;
  }
}
