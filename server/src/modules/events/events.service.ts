import { Prisma } from '@prisma/client';
import type { EventDetail, EventListQuery, EventListResponse } from '@eventsync/shared';
import { notFound, unprocessable } from '../../lib/errors';
import { prisma } from '../../lib/prisma';
import { publicDetailInclude, publicSummaryInclude, toEventDetail, toEventSummary } from './event.mapper';

type Cursor = {
  startsAt: Date;
  id: string;
};

function encodeCursor(startsAt: Date, id: string): string {
  return Buffer.from(JSON.stringify({ startsAt: startsAt.toISOString(), id }), 'utf8').toString(
    'base64url',
  );
}

function decodeCursor(raw: string): Cursor {
  try {
    const parsed = JSON.parse(Buffer.from(raw, 'base64url').toString('utf8')) as {
      startsAt?: unknown;
      id?: unknown;
    };
    const startsAt = typeof parsed.startsAt === 'string' ? new Date(parsed.startsAt) : null;

    if (
      !startsAt ||
      Number.isNaN(startsAt.getTime()) ||
      typeof parsed.id !== 'string' ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
        parsed.id,
      )
    ) {
      throw new Error('Invalid cursor');
    }

    return { startsAt, id: parsed.id };
  } catch {
    throw unprocessable('Invalid pagination cursor');
  }
}

export async function listPublishedEvents(input: EventListQuery): Promise<EventListResponse> {
  const now = new Date();
  const requestedFrom = input.from ? new Date(input.from) : now;
  const from = requestedFrom.getTime() < now.getTime() ? now : requestedFrom;
  const where: Prisma.EventWhereInput = {
    status: 'PUBLISHED',
    startsAt: input.to ? { gte: from, lte: new Date(input.to) } : { gte: from },
  };

  if (input.category) {
    where.category = input.category;
  }

  if (input.city) {
    where.city = { equals: input.city, mode: 'insensitive' };
  }

  if (input.q) {
    where.OR = [
      { title: { contains: input.q, mode: 'insensitive' } },
      { description: { contains: input.q, mode: 'insensitive' } },
      { venueName: { contains: input.q, mode: 'insensitive' } },
      { city: { contains: input.q, mode: 'insensitive' } },
      { category: { contains: input.q, mode: 'insensitive' } },
    ];
  }

  if (input.cursor) {
    const cursor = decodeCursor(input.cursor);
    where.AND = [
      {
        OR: [
          { startsAt: { gt: cursor.startsAt } },
          { startsAt: cursor.startsAt, id: { gt: cursor.id } },
        ],
      },
    ];
  }

  const rows = await prisma.event.findMany({
    where,
    include: publicSummaryInclude,
    orderBy: [{ startsAt: 'asc' }, { id: 'asc' }],
    take: input.limit + 1,
  });

  const hasMore = rows.length > input.limit;
  const page = hasMore ? rows.slice(0, input.limit) : rows;
  const last = page.at(-1);

  return {
    events: page.map(toEventSummary),
    nextCursor: hasMore && last ? encodeCursor(last.startsAt, last.id) : null,
  };
}

export async function getPublishedEvent(id: string): Promise<EventDetail> {
  const event = await prisma.event.findFirst({
    where: { id, status: 'PUBLISHED' },
    include: publicDetailInclude,
  });

  if (!event) {
    throw notFound('Event not found');
  }

  return toEventDetail(event);
}
