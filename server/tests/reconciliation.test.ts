import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { prisma } from '../src/lib/prisma';
import { redis } from '../src/lib/redis';
import { runReconciliation } from '../src/modules/reconciliation/reconciliation.service';
import { holdKey, seatKey } from '../src/modules/seats/seat.constants';
import { resetDatabase } from './helpers/db';
import { createBooking, createConfirmedBooking, holdSeats } from './helpers/bookings';
import { createPublishedEvent, createTestUser } from './helpers/events';

async function seatsFor(eventId: string) {
  return prisma.seat.findMany({
    where: { eventId },
    orderBy: [{ rowLabel: 'asc' }, { seatNumber: 'asc' }],
  });
}

describe('booking reconciliation', () => {
  const app = createApp();

  beforeEach(async () => {
    await resetDatabase();
  });

  it('expires a stale pending booking and releases its Redis hold', async () => {
    const organizer = await createTestUser('ORGANIZER');
    const customer = await createTestUser('CUSTOMER');
    const other = await createTestUser('CUSTOMER');
    const event = await createPublishedEvent(organizer.user.id, {
      rowCount: 1,
      seatsPerRow: 3,
    });
    const seats = await seatsFor(event.id);
    const hold = await holdSeats(app, event.id, customer.auth, [seats[0].id, seats[1].id]);
    const checkout = await createBooking(app, customer.auth, hold.id);

    await prisma.booking.update({
      where: { id: checkout.booking.id },
      data: { expiresAt: new Date(Date.now() - 1_000) },
    });

    const result = await runReconciliation();
    expect(result).toMatchObject({
      skipped: false,
      expired: 1,
      flagged: 0,
      releasedHolds: 1,
    });

    const booking = await prisma.booking.findUniqueOrThrow({
      where: { id: checkout.booking.id },
      include: { seats: true, payments: true },
    });
    expect(booking.status).toBe('EXPIRED');
    expect(booking.seats.every((row) => row.status === 'RELEASED')).toBe(true);
    expect(booking.payments[0].status).toBe('CREATED');

    expect(await redis.exists(holdKey(hold.id))).toBe(0);
    expect(await redis.exists(seatKey(event.id, seats[0].id))).toBe(0);
    expect(await redis.exists(seatKey(event.id, seats[1].id))).toBe(0);
    expect(await prisma.seatAllocation.count()).toBe(0);
    expect(await prisma.ticket.count()).toBe(0);

    // Freed seats can be held immediately by another customer.
    const replacement = await holdSeats(app, event.id, other.auth, [seats[0].id]);
    expect(replacement.seatIds).toEqual([seats[0].id]);

    const repeated = await runReconciliation();
    expect(repeated).toMatchObject({
      expired: 0,
      flagged: 0,
      releasedHolds: 0,
    });
  });

  it('leaves active pending bookings and their holds untouched', async () => {
    const organizer = await createTestUser('ORGANIZER');
    const customer = await createTestUser('CUSTOMER');
    const event = await createPublishedEvent(organizer.user.id, { rowCount: 1, seatsPerRow: 2 });
    const seats = await seatsFor(event.id);
    const hold = await holdSeats(app, event.id, customer.auth, [seats[0].id]);
    const checkout = await createBooking(app, customer.auth, hold.id);

    const result = await runReconciliation();
    expect(result).toMatchObject({ expired: 0, flagged: 0, releasedHolds: 0 });

    const booking = await prisma.booking.findUniqueOrThrow({
      where: { id: checkout.booking.id },
    });
    expect(booking.status).toBe('PENDING_PAYMENT');
    expect(await redis.exists(holdKey(hold.id))).toBe(1);
    expect(await redis.exists(seatKey(event.id, seats[0].id))).toBe(1);
  });

  it('flags a captured payment whose booking was never confirmed', async () => {
    const organizer = await createTestUser('ORGANIZER');
    const customer = await createTestUser('CUSTOMER');
    const event = await createPublishedEvent(organizer.user.id, { rowCount: 1, seatsPerRow: 2 });
    const seats = await seatsFor(event.id);
    const hold = await holdSeats(app, event.id, customer.auth, [seats[0].id]);
    const checkout = await createBooking(app, customer.auth, hold.id);

    await prisma.payment.update({
      where: { bookingId: checkout.booking.id },
      data: {
        status: 'CAPTURED',
        providerPaymentId: 'pay_recon_unconfirmed_1',
        verifiedAt: new Date(),
      },
    });

    const result = await runReconciliation();
    expect(result).toMatchObject({
      expired: 0,
      flagged: 1,
      releasedHolds: 1,
    });

    const booking = await prisma.booking.findUniqueOrThrow({
      where: { id: checkout.booking.id },
      include: { seats: true, payments: true },
    });
    expect(booking.status).toBe('PAYMENT_REVIEW');
    expect(booking.seats.every((row) => row.status === 'RELEASED')).toBe(true);
    expect(booking.payments[0].status).toBe('REFUND_REQUIRED');
    expect(await prisma.seatAllocation.count()).toBe(0);
    expect(await prisma.ticket.count()).toBe(0);
    expect(await redis.exists(holdKey(hold.id))).toBe(0);

    const repeated = await runReconciliation();
    expect(repeated.flagged).toBe(0);
    expect(
      (await prisma.payment.findUniqueOrThrow({ where: { bookingId: checkout.booking.id } }))
        .status,
    ).toBe('REFUND_REQUIRED');
  });

  it('does not touch a confirmed booking or its issued tickets', async () => {
    const organizer = await createTestUser('ORGANIZER');
    const customer = await createTestUser('CUSTOMER');
    const event = await createPublishedEvent(organizer.user.id, { rowCount: 1, seatsPerRow: 2 });
    const seats = await seatsFor(event.id);
    const { checkout, verified } = await createConfirmedBooking(app, customer.auth, event.id, [
      seats[0].id,
    ]);

    expect(verified.outcome).toBe('CONFIRMED');

    const result = await runReconciliation();
    expect(result).toMatchObject({ expired: 0, flagged: 0, releasedHolds: 0 });

    const booking = await prisma.booking.findUniqueOrThrow({
      where: { id: checkout.booking.id },
      include: { payments: true, tickets: true },
    });
    expect(booking.status).toBe('CONFIRMED');
    expect(booking.payments[0].status).toBe('CAPTURED');
    expect(booking.tickets).toHaveLength(1);
    expect(booking.tickets[0].status).toBe('VALID');
  });
});
