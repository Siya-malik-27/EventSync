import { env } from '../../config/env';
import { logger } from '../../lib/logger';
import { prisma } from '../../lib/prisma';
import { releaseSeatHold } from '../seats/seat-hold.service';

const RECONCILIATION_LOCK_KEY = 724_119_031;

type HoldToRelease = {
  userId: string;
  holdId: string;
  eventId: string;
  seatIds: string[];
};

export type ReconciliationResult = {
  skipped: boolean;
  expired: number;
  flagged: number;
  releasedHolds: number;
};

/**
 * One reconciler across all API instances. The transaction-scoped advisory lock
 * is released automatically even if the process crashes mid-run.
 */
export async function runReconciliation(): Promise<ReconciliationResult> {
  const now = new Date();
  const holdsToRelease: HoldToRelease[] = [];

  const outcome = await prisma.$transaction(
    async (tx) => {
      const lock = await tx.$queryRaw<Array<{ locked: boolean }>>`
        SELECT pg_try_advisory_xact_lock(${RECONCILIATION_LOCK_KEY}) AS locked
      `;

      if (!lock[0]?.locked) {
        return { skipped: true, expired: 0, flagged: 0 };
      }

      const stale = await tx.booking.findMany({
        where: { status: 'PENDING_PAYMENT', expiresAt: { lte: now } },
        take: 100,
        select: {
          id: true,
          userId: true,
          holdId: true,
          eventId: true,
          seats: { select: { seatId: true } },
        },
      });

      let expired = 0;

      for (const booking of stale) {
        const updated = await tx.booking.updateMany({
          where: {
            id: booking.id,
            status: 'PENDING_PAYMENT',
            expiresAt: { lte: now },
          },
          data: { status: 'EXPIRED' },
        });

        if (updated.count === 0) continue;

        await tx.bookingSeat.updateMany({
          where: { bookingId: booking.id, status: 'PENDING' },
          data: { status: 'RELEASED' },
        });

        holdsToRelease.push({
          userId: booking.userId,
          holdId: booking.holdId,
          eventId: booking.eventId,
          seatIds: booking.seats.map((seat) => seat.seatId),
        });
        expired += 1;
      }

      const capturedUnconfirmed = await tx.payment.findMany({
        where: {
          status: 'CAPTURED',
          booking: { status: { not: 'CONFIRMED' } },
        },
        take: 50,
        select: {
          id: true,
          providerOrderId: true,
          booking: {
            select: {
              id: true,
              userId: true,
              holdId: true,
              eventId: true,
              status: true,
              seats: { select: { seatId: true } },
            },
          },
        },
      });

      let flagged = 0;

      for (const payment of capturedUnconfirmed) {
        if (payment.booking.status === 'PAYMENT_REVIEW') continue;

        await tx.booking.update({
          where: { id: payment.booking.id },
          data: { status: 'PAYMENT_REVIEW' },
        });
        await tx.bookingSeat.updateMany({
          where: { bookingId: payment.booking.id, status: 'PENDING' },
          data: { status: 'RELEASED' },
        });
        await tx.payment.update({
          where: { id: payment.id },
          data: { status: 'REFUND_REQUIRED' },
        });

        holdsToRelease.push({
          userId: payment.booking.userId,
          holdId: payment.booking.holdId,
          eventId: payment.booking.eventId,
          seatIds: payment.booking.seats.map((seat) => seat.seatId),
        });
        flagged += 1;
      }

      return { skipped: false, expired, flagged };
    },
    { timeout: 20_000, maxWait: 10_000 },
  );

  let releasedHolds = 0;
  const seen = new Set<string>();

  for (const hold of holdsToRelease) {
    if (seen.has(hold.holdId)) continue;
    seen.add(hold.holdId);

    try {
      const released = await releaseSeatHold(hold.userId, hold.holdId);
      if (released) releasedHolds += 1;
    } catch (error) {
      logger.warn({ error, holdId: hold.holdId }, 'Could not release a reconciled hold');
    }
  }

  return {
    skipped: outcome.skipped,
    expired: outcome.expired,
    flagged: outcome.flagged,
    releasedHolds,
  };
}

export function startReconciliationWorker(
  intervalMs = env.RECONCILIATION_INTERVAL_MS,
): () => void {
  const timer = setInterval(() => {
    void runReconciliation().catch((error) => {
      logger.error({ error }, 'Booking reconciliation failed');
    });
  }, intervalMs);

  timer.unref();
  return () => clearInterval(timer);
}
