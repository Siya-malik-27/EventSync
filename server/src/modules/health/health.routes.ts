import { Router } from 'express';
import { prisma } from '../../lib/prisma';
import { redis } from '../../lib/redis';

export const healthRouter = Router();

type DependencyStatus = 'up' | 'down';

async function dependencyChecks(): Promise<{
  database: DependencyStatus;
  redis: DependencyStatus;
}> {
  const checks: { database: DependencyStatus; redis: DependencyStatus } = {
    database: 'down',
    redis: 'down',
  };

  try {
    await prisma.$queryRaw`SELECT 1`;
    checks.database = 'up';
  } catch {
    checks.database = 'down';
  }

  try {
    const pong = await redis.ping();
    checks.redis = pong === 'PONG' ? 'up' : 'down';
  } catch {
    checks.redis = 'down';
  }

  return checks;
}

healthRouter.get('/live', (_req, res) => {
  res.status(200).json({
    status: 'ok',
    timestamp: new Date().toISOString(),
  });
});

/**
 * Single probe for load balancers and container health checks. It returns 503
 * when either durable truth (PostgreSQL) or coordination state (Redis) is
 * unavailable, so traffic is not routed to an instance that cannot book seats.
 */
healthRouter.get('/', async (_req, res) => {
  const checks = await dependencyChecks();
  const ready = checks.database === 'up' && checks.redis === 'up';

  res.status(ready ? 200 : 503).json({
    status: ready ? 'ok' : 'not_ready',
    checks,
    timestamp: new Date().toISOString(),
  });
});

healthRouter.get('/ready', async (_req, res) => {
  const checks = await dependencyChecks();
  const ready = checks.database === 'up' && checks.redis === 'up';

  res.status(ready ? 200 : 503).json({
    status: ready ? 'ready' : 'not_ready',
    checks,
    timestamp: new Date().toISOString(),
  });
});
