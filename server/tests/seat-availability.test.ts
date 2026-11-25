import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app';
import { prisma } from '../src/lib/prisma';
import { redis } from '../src/lib/redis';
import { resetDatabase } from './helpers/db';
import { createPublishedEvent, createTestUser, futureDate, futureIso } from './helpers/events';

describe('event seat availability', () => {
  const app = createApp();

  beforeEach(async () => {
    await resetDatabase();
  });

  it('returns grouped seat inventory for a published event', async () => {
    const organizer = await createTestUser('ORGANIZER');
    const event = await createPublishedEvent(organizer.user.id);

    const response = await request(app).get(`/api/v1/events/${event.id}/seats`).expect(200);

    const seatMap = response.body.data.seatMap;
    expect(seatMap.event).toMatchObject({
      id: event.id,
      maxSeatsPerOrder: 4,
      seatCount: 4,
      currency: 'INR',
    });
    expect(seatMap.version).toBe(0);
    expect(seatMap.serverTime).toEqual(expect.any(String));
    expect(seatMap.sections).toHaveLength(1);
    expect(seatMap.sections[0].rows.map((row: { label: string }) => row.label)).toEqual([
      'A',
      'B',
    ]);
    expect(
      seatMap.sections[0].rows.flatMap((row: { seats: unknown[] }) => row.seats),
    ).toHaveLength(4);
    expect(
      seatMap.sections[0].rows
        .flatMap((row: { seats: Array<{ status: string; heldByMe: boolean }> }) => row.seats)
        .every(
          (seat: { status: string; heldByMe: boolean }) =>
            seat.status === 'AVAILABLE' && seat.heldByMe === false,
        ),
    ).toBe(true);
  });

  it('marks durably allocated seats as booked', async () => {
    const organizer = await createTestUser('ORGANIZER');
    const customer = await createTestUser('CUSTOMER');
    const event = await createPublishedEvent(organizer.user.id);
    const seat = await prisma.seat.findFirstOrThrow({ where: { eventId: event.id } });

    const booking = await prisma.booking.create({
      data: {
        reference: `TEST-${randomUUID()}`,
        userId: customer.user.id,
        eventId: event.id,
        holdId: randomUUID(),
        amountMinor: seat.priceMinor,
        currency: 'INR',
        expiresAt: futureDate(1),
      },
    });

    await prisma.seatAllocation.create({
      data: {
        seatId: seat.id,
        bookingId: booking.id,
        priceMinor: seat.priceMinor,
      },
    });

    const response = await request(app).get(`/api/v1/events/${event.id}/seats`).expect(200);
    const seats = response.body.data.seatMap.sections[0].rows.flatMap(
      (row: { seats: Array<{ id: string; status: string; heldByMe: boolean }> }) => row.seats,
    );
    const booked = seats.find((item: { id: string }) => item.id === seat.id);

    expect(booked).toMatchObject({ status: 'BOOKED', heldByMe: false });
  });

  it('fails closed when Redis cannot return hold state', async () => {
    const organizer = await createTestUser('ORGANIZER');
    const event = await createPublishedEvent(organizer.user.id);

    vi.spyOn(redis, 'mget').mockRejectedValueOnce(new Error('redis unavailable'));

    const response = await request(app).get(`/api/v1/events/${event.id}/seats`).expect(503);
    expect(response.body.error.code).toBe('SERVICE_UNAVAILABLE');
  });

  it('does not expose inventory for draft events', async () => {
    const organizer = await createTestUser('ORGANIZER');
    const event = await prisma.event.create({
      data: {
        organizerId: organizer.user.id,
        title: 'Draft Room',
        description: 'A draft event that should not expose seat inventory to the public yet.',
        category: 'Live Music',
        venueName: 'The Back Room',
        city: 'Bengaluru',
        startsAt: new Date(futureIso(7)),
        timezone: 'Asia/Kolkata',
        status: 'DRAFT',
      },
    });

    await request(app).get(`/api/v1/events/${event.id}/seats`).expect(404);
  });
});
