import { createServer } from 'node:http';
import { env } from './config/env';
import { createApp } from './app';
import { logger } from './lib/logger';
import { prisma } from './lib/prisma';
import { redis } from './lib/redis';
import { startHoldExpiryWorker } from './modules/seats/seat-hold.service';
import { startReconciliationWorker } from './modules/reconciliation/reconciliation.service';
import { closeSocket, initSocket } from './realtime/socket';

const app = createApp();
const httpServer = createServer(app);

initSocket(httpServer);
const stopHoldExpiryWorker = startHoldExpiryWorker();
const stopReconciliationWorker = startReconciliationWorker();

httpServer.listen(env.PORT, () => {
  logger.info(
    {
      port: env.PORT,
      environment: env.NODE_ENV,
    },
    'EventSync API listening',
  );
});

let shuttingDown = false;

async function shutdown(signal: string): Promise<void> {
  if (shuttingDown) return;
  shuttingDown = true;

  logger.info({ signal }, 'Shutting down');
  stopHoldExpiryWorker();
  stopReconciliationWorker();

  const forceExit = setTimeout(() => {
    logger.error('Graceful shutdown timed out');
    httpServer.closeAllConnections();
    process.exit(1);
  }, 10_000);
  forceExit.unref();

  httpServer.closeIdleConnections();
  await closeSocket();
  await Promise.allSettled([prisma.$disconnect(), redis.quit()]);
  clearTimeout(forceExit);
  process.exit(0);
}

process.once('SIGINT', () => void shutdown('SIGINT'));
process.once('SIGTERM', () => void shutdown('SIGTERM'));

process.on('unhandledRejection', (reason) => {
  logger.error({ reason }, 'Unhandled promise rejection');
});

process.on('uncaughtException', (error) => {
  logger.fatal({ error }, 'Uncaught exception');
  process.exit(1);
});
