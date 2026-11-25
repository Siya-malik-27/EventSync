import { randomUUID } from 'node:crypto';
import type { Role } from '@prisma/client';
import type { EventCategory } from '@eventsync/shared';
import { prisma } from '../../src/lib/prisma';
import { signAccessToken } from '../../src/lib/tokens';

export function futureDate(daysFromNow: number, hourOffset = 0): Date {
  return new Date(Date.now() + daysFromNow * 86_400_000 + hourOffset * 3_600_000);
}

export function futureIso(daysFromNow: number, hourOffset = 0): string {
  return futureDate(daysFromNow, hourOffset).toISOString();
}

export async function createTestUser(role: Role = 'ORGANIZER') {
  const suffix = randomUUID();
  const user = await prisma.user.create({
    data: {
      name: role === 'CUSTOMER' ? 'Test Customer' : 'Test Organizer',
      email: `${role.toLowerCase()}-${suffix}@test.eventsync.dev`,
      passwordHash: 'not-used-in-api-token-tests',
      role,
    },
  });

  return {
    user,
    token: signAccessToken(user),
    auth: `Bearer ${signAccessToken(user)}`,
  };
}

export function validEventPayload(overrides: Record<string, unknown> = {}) {
  return {
    title: 'Midnight Frequencies',
    description:
      'A late-night live set built around warm synths, patient grooves, and a room that knows how to listen.',
    category: 'Live Music',
    venueName: 'The Humming Tree',
    address: 'Indiranagar, Bengaluru',
    city: 'Bengaluru',
    imageUrl:
      'https://images.unsplash.com/photo-1501386761578-eac5c94b800a?auto=format&fit=crop&w=1600&q=85',
    startsAt: futureIso(7),
    endsAt: futureIso(7, 3),
    timezone: 'Asia/Kolkata',
    maxSeatsPerOrder: 4,
    ...overrides,
  };
}

export function validSectionPayload(overrides: Record<string, unknown> = {}) {
  return {
    name: 'Floor',
    priceMinor: 150_000,
    rowCount: 2,
    seatsPerRow: 4,
    sortOrder: 0,
    ...overrides,
  };
}

type PublishedEventOverrides = {
  title?: string;
  description?: string;
  category?: EventCategory;
  venueName?: string;
  city?: string;
  startsAt?: Date;
  imageUrl?: string;
  priceMinor?: number;
  maxSeatsPerOrder?: number;
  rowCount?: number;
  seatsPerRow?: number;
};

export async function createPublishedEvent(
  organizerId: string,
  overrides: PublishedEventOverrides = {},
) {
  const suffix = randomUUID().slice(0, 8);
  const startsAt = overrides.startsAt ?? futureDate(7);
  const endsAt = new Date(startsAt.getTime() + 3 * 3_600_000);

  const event = await prisma.event.create({
    data: {
      organizerId,
      title: overrides.title ?? `Published Event ${suffix}`,
      description:
        overrides.description ??
        'A carefully programmed evening with a clear point of view, a generous room, and a crowd that came for the work.',
      category: overrides.category ?? 'Live Music',
      venueName: overrides.venueName ?? 'The Humming Tree',
      address: 'Indiranagar',
      city: overrides.city ?? 'Bengaluru',
      imageUrl:
        overrides.imageUrl ??
        'https://images.unsplash.com/photo-1501386761578-eac5c94b800a?auto=format&fit=crop&w=1600&q=85',
      startsAt,
      endsAt,
      timezone: 'Asia/Kolkata',
      status: 'PUBLISHED',
      publishedAt: new Date(),
      currency: 'INR',
      maxSeatsPerOrder: overrides.maxSeatsPerOrder ?? 4,
    },
  });

  const rowCount = overrides.rowCount ?? 2;
  const seatsPerRow = overrides.seatsPerRow ?? 2;
  const rows = Array.from({ length: rowCount }, (_, index) =>
    String.fromCharCode(65 + index),
  );

  const section = await prisma.seatSection.create({
    data: {
      eventId: event.id,
      name: 'Floor',
      priceMinor: overrides.priceMinor ?? 125_000,
      currency: 'INR',
      rowCount,
      seatsPerRow,
      sortOrder: 0,
    },
  });

  await prisma.seat.createMany({
    data: rows.flatMap((rowLabel) =>
      Array.from({ length: seatsPerRow }, (_, index) => index + 1).map((seatNumber) => ({
        eventId: event.id,
        sectionId: section.id,
        rowLabel,
        seatNumber,
        priceMinor: overrides.priceMinor ?? 125_000,
        currency: 'INR',
      })),
    ),
  });

  return event;
}
