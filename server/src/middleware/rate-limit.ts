import type { Request, RequestHandler } from 'express';
import { env } from '../config/env';
import { AppError } from '../lib/errors';
import { logger } from '../lib/logger';
import { redis } from '../lib/redis';

type RateLimitOptions = {
  name: string;
  windowMs: number;
  max: number;
  key?: (req: Request) => string;
  failClosed?: boolean;
};

/**
 * Small Redis-backed fixed-window limiter.
 *
 * Seat holds fail closed because an unverified hold could violate the
 * one-owner guarantee. Auth throttling fails open: Redis is auxiliary to
 * authentication, and a Redis outage should not make login impossible.
 * Failures are logged for operators either way.
 */
export function createRateLimiter({
  name,
  windowMs,
  max,
  key,
  failClosed = false,
}: RateLimitOptions): RequestHandler {
  return async (req, res, next) => {
    const identifier = key?.(req) ?? req.ip ?? 'unknown';
    const redisKey = `ratelimit:${name}:${identifier}`;

    try {
      const count = await redis.incr(redisKey);
      if (count === 1) {
        await redis.pexpire(redisKey, windowMs);
      }

      const ttlMs = Math.max(await redis.pttl(redisKey), 0);
      res.setHeader('X-RateLimit-Limit', String(max));
      res.setHeader('X-RateLimit-Remaining', String(Math.max(0, max - count)));

      if (count > max) {
        res.setHeader('Retry-After', String(Math.max(1, Math.ceil(ttlMs / 1_000))));
        next(
          new AppError(
            429,
            'RATE_LIMITED',
            'Too many requests. Please wait before trying again.',
          ),
        );
        return;
      }

      next();
    } catch (error) {
      if (failClosed) {
        logger.warn({ error, limiter: name }, 'Rate limiter unavailable; failing closed');
        next(
          new AppError(
            503,
            'SERVICE_UNAVAILABLE',
            'Seat holds are temporarily unavailable',
          ),
        );
        return;
      }

      logger.warn({ error, limiter: name }, 'Rate limiter unavailable; failing open');
      next();
    }
  };
}

export const authRateLimit = createRateLimiter({
  name: 'auth',
  windowMs: env.AUTH_RATE_LIMIT_WINDOW_MS,
  max: env.AUTH_RATE_LIMIT_MAX,
});

export const holdRateLimit = createRateLimiter({
  name: 'holds',
  windowMs: env.HOLD_RATE_LIMIT_WINDOW_MS,
  max: env.HOLD_RATE_LIMIT_MAX,
  key: (req) => req.user?.id ?? req.ip ?? 'unknown',
  failClosed: true,
});

/**
 * Payment verification and mock completion are authenticated and cheap to
 * spam. A generous per-user window stops scripted abuse without interfering
 * with a normal checkout retry.
 */
export const paymentRateLimit = createRateLimiter({
  name: 'payments',
  windowMs: 60_000,
  max: 60,
  key: (req) => req.user?.id ?? req.ip ?? 'unknown',
});
