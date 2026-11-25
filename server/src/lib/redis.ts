import Redis from 'ioredis';
import { env } from '../config/env';
import { logger } from './logger';

export const redis = new Redis(env.REDIS_URL, {
  maxRetriesPerRequest: 2,
  enableOfflineQueue: false,
  retryStrategy(times) {
    return Math.min(times * 250, 2_000);
  },
});

redis.on('error', (error) => {
  logger.warn({ error: error.message }, 'Redis connection error');
});
