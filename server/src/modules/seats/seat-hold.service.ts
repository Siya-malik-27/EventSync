import { randomUUID } from 'node:crypto';
import type { SeatHold, SeatHoldRelease } from '@eventsync/shared';
import { env } from '../../config/env';
import { conflict, forbidden, notFound, serviceUnavailable, unprocessable } from '../../lib/errors';
import { logger } from '../../lib/logger';
import { prisma } from '../../lib/prisma';
import { redis } from '../../lib/redis';
import { emitSeatUpdate } from '../../realtime/socket';
import {
  HOLD_EXPIRY_ZSET,
  MAX_SEATS_PER_HOLD,
  eventVersionKey,
  eventVersionPrefix,
  holdExpiryDataKey,
  holdKey,
  seatKey,
  seatKeyPrefix,
} from './seat.constants';
import {
  acquireHoldScript,
  extendHoldScript,
  releaseHoldScript,
  sweepExpiredHoldScript,
} from './seat-hold.scripts';

type HoldRecord = {
  userId: string;
  eventId: string;
  seatIds: string[];
  seatCount: number;
  expiresAt: number;
  createdAt: number;
};

function parseHold(row: Record<string, string>): HoldRecord | null {
  try {
    const seatIds = JSON.parse(row.seatIds ?? '[]') as unknown;

    if (
      !row.userId ||
      !row.eventId ||
      !Array.isArray(seatIds) ||
      seatIds.some((seatId) => typeof seatId !== 'string') ||
      !row.expiresAt ||
      !row.createdAt
    ) {
      return null;
    }

    return {
      userId: row.userId,
      eventId: row.eventId,
      seatIds: seatIds as string[],
      seatCount: Number(row.seatCount ?? seatIds.length),
      expiresAt: Number(row.expiresAt),
      createdAt: Number(row.createdAt),
    };
  } catch {
    return null;
  }
}

async function redisNow(): Promise<{ nowMs: number; serverTime: string }> {
  const [seconds, microseconds] = await redis.time();
  const nowMs = Number(seconds) * 1000 + Math.floor(Number(microseconds) / 1000);

  return { nowMs, serverTime: new Date(nowMs).toISOString() };
}

export async function createSeatHold(
  userId: string,
  eventId: string,
  requestedSeatIds: string[],
): Promise<SeatHold> {
  const seatIds = Array.from(new Set(requestedSeatIds));

  const event = await prisma.event.findFirst({
    where: { id: eventId, status: 'PUBLISHED' },
    select: {
      id: true,
      maxSeatsPerOrder: true,
      seats: {
        where: { id: { in: seatIds } },
        select: { id: true },
      },
    },
  });

  if (!event) {
    throw notFound('Event not found');
  }

  if (event.seats.length !== seatIds.length) {
    const existing = new Set(event.seats.map((seat) => seat.id));
    throw unprocessable('One or more selected seats do not belong to this event.', {
      unknownSeatIds: seatIds.filter((seatId) => !existing.has(seatId)),
    });
  }

  const maxSeats = Math.min(MAX_SEATS_PER_HOLD, event.maxSeatsPerOrder);

  if (seatIds.length > maxSeats) {
    throw unprocessable(`You can hold up to ${maxSeats} seats for this event.`, {
      maxSeatsPerHold: maxSeats,
    });
  }

  const allocated = await prisma.seatAllocation.findMany({
    where: { seatId: { in: seatIds } },
    select: { seatId: true },
  });

  if (allocated.length > 0) {
    throw conflict('Some of these seats are no longer available.', 'SEATS_UNAVAILABLE', {
      seatIds: allocated.map((row) => row.seatId),
    });
  }

  const holdId = randomUUID();
  const ttlSeconds = env.SEAT_HOLD_TTL_SECONDS;
  const expiryDataTtl = ttlSeconds + 60;
  const expiryData = JSON.stringify({ eventId, seatIds });

  let result: unknown;

  try {
    result = await redis.eval(
      acquireHoldScript,
      4,
      holdKey(holdId),
      HOLD_EXPIRY_ZSET,
      holdExpiryDataKey(holdId),
      eventVersionKey(eventId),
      holdId,
      userId,
      eventId,
      JSON.stringify(seatIds),
      String(seatIds.length),
      String(ttlSeconds),
      String(expiryDataTtl),
      expiryData,
      seatKeyPrefix,
    );
  } catch (error) {
    logger.warn({ error, eventId }, 'Seat hold acquisition unavailable');
    throw serviceUnavailable('Seat holds are temporarily unavailable');
  }

  if (!Array.isArray(result) || result.length < 2) {
    throw serviceUnavailable('Seat holds are temporarily unavailable');
  }

  if (Number(result[0]) === 0) {
    throw conflict(
      'Some of these seats were just taken. Pick a different seat.',
      'SEATS_UNAVAILABLE',
      {
        seatIds: [String(result[1])],
      },
    );
  }

  const expiresAt = Number(result[1]);
  const createdAt = Number(result[2]);
  const version = Number(result[3]);
  const expiresAtIso = new Date(expiresAt).toISOString();
  const createdAtIso = new Date(createdAt).toISOString();

  emitSeatUpdate('seats:held', {
    eventId,
    seatIds,
    expiresAt: expiresAtIso,
    version,
  });

  return {
    id: holdId,
    eventId,
    seatIds,
    seatCount: seatIds.length,
    expiresAt: expiresAtIso,
    createdAt: createdAtIso,
    serverTime: createdAtIso,
  };
}

export async function getSeatHold(userId: string, holdId: string): Promise<SeatHold> {
  let row: Record<string, string>;

  try {
    row = await redis.hgetall(holdKey(holdId));
  } catch (error) {
    logger.warn({ error, holdId }, 'Seat hold lookup unavailable');
    throw serviceUnavailable('Seat holds are temporarily unavailable');
  }

  const hold = parseHold(row);

  if (!hold || hold.userId !== userId) {
    throw notFound('Seat hold not found or expired');
  }

  const { nowMs, serverTime } = await redisNow();

  if (hold.expiresAt <= nowMs) {
    throw notFound('Seat hold not found or expired');
  }

  return {
    id: holdId,
    eventId: hold.eventId,
    seatIds: hold.seatIds,
    seatCount: hold.seatCount,
    expiresAt: new Date(hold.expiresAt).toISOString(),
    createdAt: new Date(hold.createdAt).toISOString(),
    serverTime,
  };
}

/**
 * Confirmation re-checks that the hold still owns every seat immediately before
 * the database transaction. Redis is only advisory, but this prevents a paid
 * booking from claiming seats that were released before confirmation.
 */
export async function holdStillOwnsSeats(input: {
  userId: string;
  holdId: string;
  eventId: string;
  seatIds: string[];
}): Promise<boolean> {
  try {
    const [row, now] = await Promise.all([redis.hgetall(holdKey(input.holdId)), redis.time()]);
    const hold = parseHold(row);
    const nowMs = Number(now[0]) * 1000 + Math.floor(Number(now[1]) / 1000);

    if (
      !hold ||
      hold.userId !== input.userId ||
      hold.eventId !== input.eventId ||
      hold.expiresAt <= nowMs ||
      hold.seatIds.length !== input.seatIds.length
    ) {
      return false;
    }

    const expected = new Set(input.seatIds);

    if (hold.seatIds.some((seatId) => !expected.has(seatId))) {
      return false;
    }

    const tokens = await redis.mget(hold.seatIds.map((seatId) => seatKey(input.eventId, seatId)));

    return tokens.every((token) => token === input.holdId);
  } catch (error) {
    logger.warn({ error, holdId: input.holdId }, 'Seat hold confirmation check unavailable');
    throw serviceUnavailable('Seat holds are temporarily unavailable');
  }
}

export async function bumpEventVersion(eventId: string): Promise<number> {
  try {
    const key = eventVersionKey(eventId);
    const version = await redis.incr(key);
    await redis.expire(key, 86_400);
    return version;
  } catch (error) {
    logger.warn({ error, eventId }, 'Could not bump the seat event version');
    return 0;
  }
}

export type CheckoutHoldExtension = {
  holdId: string;
  expiresAt: string;
  serverTime: string;
};

/**
 * Extend an existing selection hold to the checkout window. The Lua script
 * verifies ownership and every seat token before changing any TTL, so a stale
 * hold can never extend seats that another customer now owns.
 */
export async function extendSeatHoldForCheckout(
  userId: string,
  holdId: string,
): Promise<CheckoutHoldExtension> {
  let result: unknown;

  try {
    result = await redis.eval(
      extendHoldScript,
      3,
      holdKey(holdId),
      HOLD_EXPIRY_ZSET,
      holdExpiryDataKey(holdId),
      holdId,
      userId,
      String(env.CHECKOUT_HOLD_TTL_SECONDS),
      seatKeyPrefix,
    );
  } catch (error) {
    logger.warn({ error, holdId }, 'Seat hold checkout extension unavailable');
    throw serviceUnavailable('Seat holds are temporarily unavailable');
  }

  if (!Array.isArray(result) || result.length === 0) {
    throw serviceUnavailable('Seat holds are temporarily unavailable');
  }

  if (Number(result[0]) === 0) {
    throw notFound('Seat hold not found or expired');
  }

  if (Number(result[0]) === -1) {
    throw notFound('Seat hold not found or expired');
  }

  if (Number(result[0]) === -2) {
    throw conflict(
      'Some of these seats are no longer held by this checkout.',
      'SEATS_UNAVAILABLE',
      {
        seatIds: [String(result[1])],
      },
    );
  }

  return {
    holdId,
    expiresAt: new Date(Number(result[1])).toISOString(),
    serverTime: new Date(Number(result[2])).toISOString(),
  };
}

export async function releaseSeatHold(
  userId: string,
  holdId: string,
): Promise<SeatHoldRelease | null> {
  let result: unknown;

  try {
    result = await redis.eval(
      releaseHoldScript,
      3,
      holdKey(holdId),
      holdExpiryDataKey(holdId),
      HOLD_EXPIRY_ZSET,
      holdId,
      userId,
      seatKeyPrefix,
      eventVersionPrefix,
    );
  } catch (error) {
    logger.warn({ error, holdId }, 'Seat hold release unavailable');
    throw serviceUnavailable('Seat holds are temporarily unavailable');
  }

  if (!Array.isArray(result) || result.length === 0) {
    throw serviceUnavailable('Seat holds are temporarily unavailable');
  }

  if (Number(result[0]) === -1) {
    throw forbidden('This seat hold belongs to another session');
  }

  if (Number(result[0]) === 0) {
    return null;
  }

  const eventId = String(result[1]);
  const seatIds = JSON.parse(String(result[2])) as string[];
  const version = Number(result[3]);

  emitSeatUpdate('seats:released', {
    eventId,
    seatIds,
    version,
    reason: 'released',
  });

  const { serverTime } = await redisNow();

  return {
    eventId,
    seatIds,
    releasedAt: serverTime,
    version,
  };
}

export async function sweepExpiredHolds(limit = 100): Promise<number> {
  let dueHoldIds: string[];

  try {
    dueHoldIds = await redis.zrangebyscore(
      HOLD_EXPIRY_ZSET,
      '-inf',
      String(Date.now()),
      'LIMIT',
      0,
      limit,
    );
  } catch (error) {
    logger.warn({ error }, 'Seat hold expiry sweep unavailable');
    return 0;
  }

  let released = 0;

  for (const holdId of dueHoldIds) {
    try {
      const result = await redis.eval(
        sweepExpiredHoldScript,
        3,
        HOLD_EXPIRY_ZSET,
        holdKey(holdId),
        holdExpiryDataKey(holdId),
        holdId,
        seatKeyPrefix,
        eventVersionPrefix,
      );

      if (Array.isArray(result) && result.length >= 3) {
        emitSeatUpdate('seats:released', {
          eventId: String(result[0]),
          seatIds: JSON.parse(String(result[1])) as string[],
          version: Number(result[2]),
          reason: 'expired',
        });
        released += 1;
      }
    } catch (error) {
      logger.warn({ error, holdId }, 'Failed to sweep an expired seat hold');
    }
  }

  return released;
}

export function startHoldExpiryWorker(intervalMs = 1_000): () => void {
  const timer = setInterval(() => {
    void sweepExpiredHolds();
  }, intervalMs);

  timer.unref();
  return () => clearInterval(timer);
}
