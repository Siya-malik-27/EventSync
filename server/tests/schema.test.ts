import bcrypt from 'bcryptjs';
import { beforeEach, describe, expect, it } from 'vitest';
import { prisma } from '../src/lib/prisma';
import { resetDatabase } from './helpers/db';

describe('database integrity constraints', () => {
  beforeEach(async () => {
    await resetDatabase();
  });

  it('prevents two confirmed allocations for the same seat', async () => {
    const organizer = await prisma.user.create({
      data: {
        name: 'Organizer',
        email: 'organizer@test.eventsync.dev',
        passwordHash: await bcrypt.hash('Organizer123', 10),
        role: 'ORGANIZER',
      },
    });

    const event = await prisma.event.create({
      data: {
        organizerId: organizer.id,
        title: 'Constraint Test Event',
        category: 'Test',
        venueName: 'Test Venue',
        city: 'Bengaluru',
        startsAt: new Date(Date.now() + 86_400_000),
        status: 'PUBLISHED',
      },
    });

    const section = await prisma.seatSection.create({
      data: {
        eventId: event.id,
        name: 'Floor',
        priceMinor: 50_000,
        rowCount: 1,
        seatsPerRow: 1,
      },
    });

    const seat = await prisma.seat.create({
      data: {
        eventId: event.id,
        sectionId: section.id,
        rowLabel: 'A',
        seatNumber: 1,
        priceMinor: 50_000,
      },
    });

    const firstBooking = await prisma.booking.create({
      data: {
        reference: 'ES-TEST-1',
        userId: organizer.id,
        eventId: event.id,
        holdId: 'hold-test-1',
        amountMinor: 50_000,
        expiresAt: new Date(Date.now() + 600_000),
      },
    });

    const secondBooking = await prisma.booking.create({
      data: {
        reference: 'ES-TEST-2',
        userId: organizer.id,
        eventId: event.id,
        holdId: 'hold-test-2',
        amountMinor: 50_000,
        expiresAt: new Date(Date.now() + 600_000),
      },
    });

    await prisma.seatAllocation.create({
      data: {
        seatId: seat.id,
        bookingId: firstBooking.id,
        priceMinor: 50_000,
      },
    });

    await expect(
      prisma.seatAllocation.create({
        data: {
          seatId: seat.id,
          bookingId: secondBooking.id,
          priceMinor: 50_000,
        },
      }),
    ).rejects.toMatchObject({ code: 'P2002' });
  });

  it('prevents duplicate seat identities inside an event section', async () => {
    const organizer = await prisma.user.create({
      data: {
        name: 'Organizer',
        email: 'organizer2@test.eventsync.dev',
        passwordHash: await bcrypt.hash('Organizer123', 10),
        role: 'ORGANIZER',
      },
    });

    const event = await prisma.event.create({
      data: {
        organizerId: organizer.id,
        title: 'Seat Identity Event',
        category: 'Test',
        venueName: 'Test Venue',
        city: 'Mumbai',
        startsAt: new Date(Date.now() + 86_400_000),
      },
    });

    const section = await prisma.seatSection.create({
      data: {
        eventId: event.id,
        name: 'Balcony',
        priceMinor: 25_000,
        rowCount: 1,
        seatsPerRow: 2,
      },
    });

    const seatData = {
      eventId: event.id,
      sectionId: section.id,
      rowLabel: 'A',
      seatNumber: 1,
      priceMinor: 25_000,
    };

    await prisma.seat.create({ data: seatData });

    await expect(prisma.seat.create({ data: seatData })).rejects.toMatchObject({
      code: 'P2002',
    });
  });
});
