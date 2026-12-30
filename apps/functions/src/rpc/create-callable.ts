import * as logger from 'firebase-functions/logger';
import { CallableOptions, CallableRequest, HttpsError, onCall } from 'firebase-functions/v2/https';
import { z } from 'zod';

import { SpotifyApiError } from '../spotify/spotify-errors.js';

export interface CallableContext {
  request: CallableRequest<unknown>;
  uid: string;
}

export interface CreateCallableConfig<TInput, TOutput> {
  handler: (input: TInput, ctx: CallableContext) => Promise<TOutput>;
  inputSchema?: z.ZodType<TInput>;
  options?: CallableOptions;
  outputSchema?: z.ZodType<TOutput>;
  requireAuth?: boolean;
}

export function createCallable<TInput = unknown, TOutput = unknown>(
  config: CreateCallableConfig<TInput, TOutput>
) {
  const { handler, inputSchema, options, outputSchema, requireAuth = true } = config;

  const runner = async (request: CallableRequest<unknown>): Promise<TOutput> => {
    let uid = '';

    if (requireAuth) {
      if (!request.auth) {
        throw new HttpsError('unauthenticated', 'Authentication required.');
      }
      if (request.auth.token.allowed !== true || !request.auth.uid.startsWith('spotify_')) {
        throw new HttpsError('permission-denied', 'Account is not authorized for this console.');
      }
      uid = request.auth.uid;
    }

    let parsedInput: TInput;
    if (inputSchema) {
      const result = inputSchema.safeParse(request.data);
      if (!result.success) {
        const message = result.error.issues
          .map((issue) => `${issue.path.join('.') || 'input'}: ${issue.message}`)
          .join(', ');
        throw new HttpsError('invalid-argument', `Invalid request: ${message}`);
      }
      parsedInput = result.data;
    } else {
      parsedInput = request.data as TInput;
    }

    try {
      const output = await handler(parsedInput, { request, uid });
      const validated = outputSchema ? outputSchema.parse(output) : output;
      return stripUndefined(validated);
    } catch (error) {
      if (error instanceof HttpsError) {
        throw error;
      }

      if (error instanceof SpotifyApiError) {
        logger.error('Spotify API failure in callable', {
          message: error.message,
          status: error.status,
          uid
        });
        if (error.isRateLimit) {
          throw new HttpsError(
            'resource-exhausted',
            'Spotify rate limit reached. Please retry in a few moments.'
          );
        }
        if (error.isUnauthorized) {
          throw new HttpsError('unauthenticated', 'Spotify session expired. Please sign in again.');
        }
        if (error.isNotFound) {
          throw new HttpsError('not-found', 'Requested Spotify resource was not found.');
        }
        throw new HttpsError('internal', `Spotify API error (${error.status}).`);
      }

      logger.error('Unhandled error in callable', {
        error: error instanceof Error ? { message: error.message, stack: error.stack } : error,
        uid
      });
      throw new HttpsError(
        'internal',
        error instanceof Error ? error.message : 'Unexpected internal error.'
      );
    }
  };

  return {
    callable: onCall({ cors: true, ...options }, runner),
    runner
  };
}

function stripUndefined<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefined(item)) as T;
  }

  if (value !== null && typeof value === 'object') {
    const cleaned: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(value)) {
      if (val !== undefined) {
        cleaned[key] = stripUndefined(val);
      }
    }
    return cleaned as T;
  }

  return value;
}
