import type {
  EventSeatMap,
  SeatAvailabilityStatus,
  SeatMapRow,
  SeatMapSeat,
} from '@eventsync/shared';
import { notFound, serviceUnavailable } from '../../lib/errors';
import { prisma } from '../../lib/prisma';
import { redis } from '../../lib/redis';
import { eventVersionKey, holdKey, seatKey } from './seat.constants';
import { rowLabel } from './seat-layout';

type SeatRow = {
  id: string;
  rowLabel: string;
  seatNumber: number;
  priceMinor: number;
  currency: string;
  allocation: { id: string } | null;
};

function buildRows(
  rowCount: number,
  seats: SeatRow[],
  statuses: Map<string, { status: SeatAvailabilityStatus; heldByMe: boolean }>,
): SeatMapRow[] {
  const byRow = new Map<string, SeatRow[]>();

  for (const seat of seats) {
    const current = byRow.get(seat.rowLabel) ?? [];
    current.push(seat);
    byRow.set(seat.rowLabel, current);
  }

  const rows: SeatMapRow[] = [];

  for (let index = 0; index < rowCount; index += 1) {
    const label = rowLabel(index);
    const rowSeats = (byRow.get(label) ?? []).sort((a, b) => a.seatNumber - b.seatNumber);

    if (rowSeats.length === 0) continue;

    rows.push({
      label,
      seats: rowSeats.map<SeatMapSeat>((seat) => {
        const availability = statuses.get(seat.id) ?? {
          status: 'AVAILABLE' as const,
          heldByMe: false,
        };

        return {
          id: seat.id,
          rowLabel: seat.rowLabel,
          seatNumber: seat.seatNumber,
          priceMinor: seat.priceMinor,
          currency: seat.currency,
          status: availability.status,
          heldByMe: availability.heldByMe,
        };
      }),
    });
  }

  return rows;
}

export async function getEventSeatMap(
  eventId: string,
  currentUserId?: string,
): Promise<EventSeatMap> {
  const event = await prisma.event.findFirst({
    where: { id: eventId, status: 'PUBLISHED' },
    select: {
      id: true,
      title: true,
      venueName: true,
      city: true,
      startsAt: true,
      timezone: true,
      currency: true,
      maxSeatsPerOrder: true,
      sections: {
        orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
        select: {
          id: true,
          name: true,
          priceMinor: true,
          currency: true,
          rowCount: true,
          seatsPerRow: true,
          sortOrder: true,
          seats: {
            select: {
              id: true,
              rowLabel: true,
              seatNumber: true,
              priceMinor: true,
              currency: true,
              allocation: { select: { id: true } },
            },
          },
        },
      },
    },
  });

  if (!event) {
    throw notFound('Event not found');
  }

  const seats = event.sections.flatMap((section) => section.seats);
  const seatKeys = seats.map((seat) => seatKey(event.id, seat.id));

  let version: number;
  let holdTokens: Array<string | null>;
  let serverTime: Date;
  const holdOwners = new Map<string, string>();

  try {
    const values = seatKeys.length
      ? await redis.mget(eventVersionKey(event.id), ...seatKeys)
      : await redis.mget(eventVersionKey(event.id));

    version = Number(values[0] ?? 0);
    holdTokens = values.slice(1);

    const holdIds = Array.from(
      new Set(holdTokens.filter((token): token is string => Boolean(token))),
    );

    if (holdIds.length > 0) {
      const pipeline = redis.pipeline();
      for (const holdId of holdIds) {
        pipeline.hget(holdKey(holdId), 'userId');
      }

      const owners = await pipeline.exec();
      owners?.forEach(([error, owner], index) => {
        if (!error && typeof owner === 'string') {
          holdOwners.set(holdIds[index], owner);
        }
      });
    }

    const [seconds, microseconds] = await redis.time();
    serverTime = new Date(Number(seconds) * 1000 + Math.floor(Number(microseconds) / 1000));
  } catch {
    throw serviceUnavailable('Live seat availability is temporarily unavailable');
  }

  const statuses = new Map<string, { status: SeatAvailabilityStatus; heldByMe: boolean }>();

  seats.forEach((seat, index) => {
    const token = holdTokens[index];
    if (seat.allocation) {
      statuses.set(seat.id, { status: 'BOOKED', heldByMe: false });
      return;
    }

    if (token) {
      statuses.set(seat.id, {
        status: 'HELD',
        heldByMe: Boolean(currentUserId && holdOwners.get(token) === currentUserId),
      });
      return;
    }

    statuses.set(seat.id, { status: 'AVAILABLE', heldByMe: false });
  });

  return {
    event: {
      id: event.id,
      title: event.title,
      venueName: event.venueName,
      city: event.city,
      startsAt: event.startsAt.toISOString(),
      timezone: event.timezone,
      currency: event.currency,
      maxSeatsPerOrder: event.maxSeatsPerOrder,
      seatCount: seats.length,
    },
    sections: event.sections.map((section) => ({
      id: section.id,
      name: section.name,
      priceMinor: section.priceMinor,
      currency: section.currency,
      rowCount: section.rowCount,
      seatsPerRow: section.seatsPerRow,
      sortOrder: section.sortOrder,
      rows: buildRows(section.rowCount, section.seats, statuses),
    })),
    serverTime: serverTime.toISOString(),
    version,
  };
}
