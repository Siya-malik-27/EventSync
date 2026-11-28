import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { prisma } from '../src/lib/prisma';
import { redis } from '../src/lib/redis';
import { holdKey, seatKey } from '../src/modules/seats/seat.constants';
import {
  createMockCapturedPayment,
  signProviderPayment,
} from '../src/modules/payments/payment.provider';
import { resetDatabase } from './helpers/db';
import {
  createBooking,
  holdSeats,
  simulateCapturedPayment,
  verifyCapturedPayment,
} from './helpers/bookings';
import { createPublishedEvent, createTestUser } from './helpers/events';

async function seatsFor(eventId: string) {
  return prisma.seat.findMany({
    where: { eventId },
    orderBy: [{ rowLabel: 'asc' }, { seatNumber: 'asc' }],
  });
}

describe('payment verification and confirmation', () => {
  const app = createApp();

  beforeEach(async () => {
    await resetDatabase();
  });

  it('verifies a captured mock payment and confirms the booking exactly once', async () => {
    const organizer = await createTestUser('ORGANIZER');
    const customer = await createTestUser('CUSTOMER');
    const event = await createPublishedEvent(organizer.user.id, {
      priceMinor: 80_000,
      rowCount: 1,
      seatsPerRow: 4,
    });
    const seats = await seatsFor(event.id);
    const hold = await holdSeats(app, event.id, customer.auth, [seats[0].id, seats[1].id]);
    const checkout = await createBooking(app, customer.auth, hold.id);

    const captured = await simulateCapturedPayment(app, customer.auth, checkout.booking.id);
    expect(captured.orderId).toBe(checkout.checkout!.orderId);
    expect(captured.signature).toMatch(/^[a-f0-9]{64}$/);

    const verified = await verifyCapturedPayment(app, customer.auth, captured);
    expect(verified.outcome).toBe('CONFIRMED');
    expect(verified.booking.status).toBe('CONFIRMED');
    expect(verified.booking.paymentStatus).toBe('CAPTURED');
    expect(verified.booking.confirmedAt).toEqual(expect.any(String));
    expect(verified.booking.tickets).toHaveLength(2);
    expect(verified.booking.ticketCount).toBe(2);
    expect(verified.booking.tickets.every((ticket) => ticket.status === 'VALID')).toBe(true);

    const booking = await prisma.booking.findUniqueOrThrow({
      where: { id: checkout.booking.id },
    });
    expect(booking.status).toBe('CONFIRMED');
    expect(booking.confirmedAt).not.toBeNull();

    const payment = await prisma.payment.findUniqueOrThrow({
      where: { bookingId: booking.id },
    });
    expect(payment.status).toBe('CAPTURED');
    expect(payment.providerPaymentId).toBe(captured.paymentId);
    expect(payment.method).toBe('mock_test_card');
    expect(payment.verifiedAt).not.toBeNull();

    const [allocations, bookingSeats, tickets] = await Promise.all([
      prisma.seatAllocation.findMany({ where: { bookingId: booking.id } }),
      prisma.bookingSeat.findMany({ where: { bookingId: booking.id } }),
      prisma.ticket.findMany({ where: { bookingId: booking.id } }),
    ]);
    expect(allocations).toHaveLength(2);
    expect(bookingSeats.every((row) => row.status === 'CONFIRMED')).toBe(true);
    expect(tickets).toHaveLength(2);

    // Confirmation releases the temporary Redis coordination keys.
    expect(await redis.exists(holdKey(hold.id))).toBe(0);
    expect(await redis.exists(seatKey(event.id, seats[0].id))).toBe(0);
    expect(await redis.exists(seatKey(event.id, seats[1].id))).toBe(0);

    const repeated = await verifyCapturedPayment(app, customer.auth, captured);
    expect(repeated.outcome).toBe('ALREADY_CONFIRMED');
    expect(repeated.booking.tickets).toHaveLength(2);
    expect(await prisma.ticket.count()).toBe(2);
    expect(await prisma.seatAllocation.count()).toBe(2);

    const otherPayment = await createMockCapturedPayment({
      orderId: captured.orderId,
      amountMinor: checkout.booking.amountMinor,
      currency: 'INR',
    });
    const reused = await request(app)
      .post('/api/v1/payments/verify')
      .set('Authorization', customer.auth)
      .send({
        orderId: captured.orderId,
        paymentId: otherPayment.paymentId,
        signature: otherPayment.signature,
      })
      .expect(409);
    expect(reused.body.error.code).toBe('PAYMENT_CONFLICT');
  });

  it('rejects forged signatures, cross-booking payment IDs, and other users', async () => {
    const organizer = await createTestUser('ORGANIZER');
    const customer = await createTestUser('CUSTOMER');
    const other = await createTestUser('CUSTOMER');
    const event = await createPublishedEvent(organizer.user.id, { rowCount: 2, seatsPerRow: 2 });
    const seats = await seatsFor(event.id);

    const hold = await holdSeats(app, event.id, customer.auth, [seats[0].id]);
    const checkout = await createBooking(app, customer.auth, hold.id);
    const captured = await simulateCapturedPayment(app, customer.auth, checkout.booking.id);

    const forged = `${captured.signature.slice(0, -1)}${captured.signature.endsWith('a') ? 'b' : 'a'}`;
    const forgedResponse = await request(app)
      .post('/api/v1/payments/verify')
      .set('Authorization', customer.auth)
      .send({ orderId: captured.orderId, paymentId: captured.paymentId, signature: forged })
      .expect(422);
    expect(forgedResponse.body.error.code).toBe('VALIDATION_ERROR');
    expect(
      (await prisma.booking.findUniqueOrThrow({ where: { id: checkout.booking.id } })).status,
    ).toBe('PENDING_PAYMENT');

    await request(app)
      .post('/api/v1/payments/verify')
      .set('Authorization', other.auth)
      .send({
        orderId: captured.orderId,
        paymentId: captured.paymentId,
        signature: captured.signature,
      })
      .expect(404);

    const otherHold = await holdSeats(app, event.id, other.auth, [seats[1].id]);
    const otherCheckout = await createBooking(app, other.auth, otherHold.id);

    const crossed = await request(app)
      .post('/api/v1/payments/verify')
      .set('Authorization', other.auth)
      .send({
        orderId: otherCheckout.checkout!.orderId,
        paymentId: captured.paymentId,
        signature: signProviderPayment(otherCheckout.checkout!.orderId, captured.paymentId),
      })
      .expect(422);
    expect(crossed.body.error.code).toBe('VALIDATION_ERROR');

    const unknownPaymentId = 'pay_mock_missing_000000000000';
    await request(app)
      .post('/api/v1/payments/verify')
      .set('Authorization', customer.auth)
      .send({
        orderId: captured.orderId,
        paymentId: unknownPaymentId,
        signature: signProviderPayment(captured.orderId, unknownPaymentId),
      })
      .expect(404);

    await request(app)
      .post('/api/v1/payments/verify')
      .send({
        orderId: captured.orderId,
        paymentId: captured.paymentId,
        signature: captured.signature,
      })
      .expect(401);

    expect(await prisma.ticket.count()).toBe(0);
    expect(await prisma.seatAllocation.count()).toBe(0);
  });

  it('puts a tampered amount into refund review without issuing seats or tickets', async () => {
    const organizer = await createTestUser('ORGANIZER');
    const customer = await createTestUser('CUSTOMER');
    const event = await createPublishedEvent(organizer.user.id, {
      priceMinor: 50_000,
      rowCount: 1,
      seatsPerRow: 2,
    });
    const seats = await seatsFor(event.id);
    const hold = await holdSeats(app, event.id, customer.auth, [seats[0].id]);
    const checkout = await createBooking(app, customer.auth, hold.id);

    const tampered = await createMockCapturedPayment({
      orderId: checkout.checkout!.orderId,
      amountMinor: checkout.booking.amountMinor - 100,
      currency: 'INR',
    });

    const response = await request(app)
      .post('/api/v1/payments/verify')
      .set('Authorization', customer.auth)
      .send({
        orderId: checkout.checkout!.orderId,
        paymentId: tampered.paymentId,
        signature: tampered.signature,
      })
      .expect(422);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');

    const booking = await prisma.booking.findUniqueOrThrow({
      where: { id: checkout.booking.id },
      include: { seats: true, payments: true },
    });
    expect(booking.status).toBe('PAYMENT_REVIEW');
    expect(booking.payments[0].status).toBe('REFUND_REQUIRED');
    expect(booking.payments[0].providerPaymentId).toBe(tampered.paymentId);
    expect(booking.seats.every((row) => row.status === 'RELEASED')).toBe(true);
    expect(await prisma.seatAllocation.count()).toBe(0);
    expect(await prisma.ticket.count()).toBe(0);
    expect(await redis.exists(holdKey(hold.id))).toBe(0);
  });

  it('puts an expired checkout into refund review when payment arrives late', async () => {
    const organizer = await createTestUser('ORGANIZER');
    const customer = await createTestUser('CUSTOMER');
    const event = await createPublishedEvent(organizer.user.id, { rowCount: 1, seatsPerRow: 2 });
    const seats = await seatsFor(event.id);
    const hold = await holdSeats(app, event.id, customer.auth, [seats[0].id]);
    const checkout = await createBooking(app, customer.auth, hold.id);

    await prisma.booking.update({
      where: { id: checkout.booking.id },
      data: { expiresAt: new Date(Date.now() - 60_000) },
    });

    const mockPayment = await createMockCapturedPayment({
      orderId: checkout.checkout!.orderId,
      amountMinor: checkout.booking.amountMinor,
      currency: 'INR',
    });
    const captured = {
      result: 'captured' as const,
      testMode: true as const,
      orderId: checkout.checkout!.orderId,
      ...mockPayment,
    };

    const verified = await verifyCapturedPayment(app, customer.auth, captured);
    expect(verified.outcome).toBe('PAYMENT_REVIEW');
    expect(verified.booking.status).toBe('PAYMENT_REVIEW');
    expect(verified.booking.paymentStatus).toBe('REFUND_REQUIRED');
    expect(verified.booking.tickets).toEqual([]);

    expect(await prisma.seatAllocation.count()).toBe(0);
    expect(await prisma.ticket.count()).toBe(0);
    expect(await redis.exists(holdKey(hold.id))).toBe(0);
  });

  it('puts a captured payment into review when the hold no longer owns its seats', async () => {
    const organizer = await createTestUser('ORGANIZER');
    const customer = await createTestUser('CUSTOMER');
    const other = await createTestUser('CUSTOMER');
    const event = await createPublishedEvent(organizer.user.id, { rowCount: 1, seatsPerRow: 2 });
    const seats = await seatsFor(event.id);
    const hold = await holdSeats(app, event.id, customer.auth, [seats[0].id]);
    const checkout = await createBooking(app, customer.auth, hold.id);

    await redis.del(holdKey(hold.id));
    await redis.del(seatKey(event.id, seats[0].id));

    const mockPayment = await createMockCapturedPayment({
      orderId: checkout.checkout!.orderId,
      amountMinor: checkout.booking.amountMinor,
      currency: 'INR',
    });
    const captured = {
      result: 'captured' as const,
      testMode: true as const,
      orderId: checkout.checkout!.orderId,
      ...mockPayment,
    };

    const verified = await verifyCapturedPayment(app, customer.auth, captured);
    expect(verified.outcome).toBe('PAYMENT_REVIEW');
    expect(verified.booking.status).toBe('PAYMENT_REVIEW');
    expect(verified.booking.paymentStatus).toBe('REFUND_REQUIRED');
    expect(verified.booking.tickets).toEqual([]);
    expect(await prisma.ticket.count()).toBe(0);

    // The seat is free for another customer because no allocation was created.
    const replacement = await holdSeats(app, event.id, other.auth, [seats[0].id]);
    expect(replacement.seatIds).toEqual([seats[0].id]);
  });

  it('handles a failed payment and allows a later successful retry', async () => {
    const organizer = await createTestUser('ORGANIZER');
    const customer = await createTestUser('CUSTOMER');
    const event = await createPublishedEvent(organizer.user.id, { rowCount: 1, seatsPerRow: 2 });
    const seats = await seatsFor(event.id);
    const hold = await holdSeats(app, event.id, customer.auth, [seats[0].id]);
    const checkout = await createBooking(app, customer.auth, hold.id);

    const failed = await request(app)
      .post('/api/v1/payments/mock/complete')
      .set('Authorization', customer.auth)
      .send({ bookingId: checkout.booking.id, outcome: 'failure' })
      .expect(200);
    expect(failed.body.data.result).toBe('failed');

    let payment = await prisma.payment.findUniqueOrThrow({
      where: { bookingId: checkout.booking.id },
    });
    expect(payment.status).toBe('FAILED');
    expect(
      (await prisma.booking.findUniqueOrThrow({ where: { id: checkout.booking.id } })).status,
    ).toBe('PENDING_PAYMENT');

    const retried = await simulateCapturedPayment(app, customer.auth, checkout.booking.id);
    const verified = await verifyCapturedPayment(app, customer.auth, retried);
    expect(verified.outcome).toBe('CONFIRMED');
    expect(verified.booking.tickets).toHaveLength(1);

    payment = await prisma.payment.findUniqueOrThrow({
      where: { bookingId: checkout.booking.id },
    });
    expect(payment.status).toBe('CAPTURED');
    expect(payment.providerPaymentId).toBe(retried.paymentId);

    await request(app)
      .post('/api/v1/payments/mock/complete')
      .set('Authorization', customer.auth)
      .send({ bookingId: checkout.booking.id, outcome: 'failure' })
      .expect(409);
    expect(
      (await prisma.booking.findUniqueOrThrow({ where: { id: checkout.booking.id } })).status,
    ).toBe('CONFIRMED');
  });

  it('does not confirm an authorized-but-not-captured payment', async () => {
    const organizer = await createTestUser('ORGANIZER');
    const customer = await createTestUser('CUSTOMER');
    const event = await createPublishedEvent(organizer.user.id, { rowCount: 1, seatsPerRow: 2 });
    const seats = await seatsFor(event.id);
    const hold = await holdSeats(app, event.id, customer.auth, [seats[0].id]);
    const checkout = await createBooking(app, customer.auth, hold.id);
    const captured = await simulateCapturedPayment(app, customer.auth, checkout.booking.id);

    await redis.hset(`mock:payment:${captured.paymentId}`, { status: 'authorized' });

    const pending = await request(app)
      .post('/api/v1/payments/verify')
      .set('Authorization', customer.auth)
      .send({
        orderId: captured.orderId,
        paymentId: captured.paymentId,
        signature: captured.signature,
      })
      .expect(409);
    expect(pending.body.error.code).toBe('PAYMENT_NOT_CAPTURED');
    expect(await prisma.ticket.count()).toBe(0);

    await redis.hset(`mock:payment:${captured.paymentId}`, { status: 'captured' });
    const verified = await verifyCapturedPayment(app, customer.auth, captured);
    expect(verified.outcome).toBe('CONFIRMED');
    expect(await prisma.ticket.count()).toBe(1);
  });

  it('confirms one booking under concurrent verification without duplicates', async () => {
    const organizer = await createTestUser('ORGANIZER');
    const customer = await createTestUser('CUSTOMER');
    const event = await createPublishedEvent(organizer.user.id, {
      rowCount: 1,
      seatsPerRow: 3,
    });
    const seats = await seatsFor(event.id);
    const hold = await holdSeats(app, event.id, customer.auth, [seats[0].id, seats[1].id]);
    const checkout = await createBooking(app, customer.auth, hold.id);
    const captured = await simulateCapturedPayment(app, customer.auth, checkout.booking.id);

    const payload = {
      orderId: captured.orderId,
      paymentId: captured.paymentId,
      signature: captured.signature,
    };

    const [first, second] = await Promise.all([
      request(app)
        .post('/api/v1/payments/verify')
        .set('Authorization', customer.auth)
        .send(payload),
      request(app)
        .post('/api/v1/payments/verify')
        .set('Authorization', customer.auth)
        .send(payload),
    ]);

    expect([first.status, second.status]).toEqual([200, 200]);
    expect([first.body.data.outcome, second.body.data.outcome].sort()).toEqual([
      'ALREADY_CONFIRMED',
      'CONFIRMED',
    ]);

    expect(await prisma.booking.count()).toBe(1);
    expect(await prisma.payment.count()).toBe(1);
    expect(await prisma.seatAllocation.count()).toBe(2);
    expect(await prisma.ticket.count()).toBe(2);
    expect(await prisma.bookingSeat.count({ where: { status: 'CONFIRMED' } })).toBe(2);
  });

  it('returns idempotent checkout data for a confirmed booking', async () => {
    const organizer = await createTestUser('ORGANIZER');
    const customer = await createTestUser('CUSTOMER');
    const event = await createPublishedEvent(organizer.user.id, { rowCount: 1, seatsPerRow: 2 });
    const seats = await seatsFor(event.id);
    const hold = await holdSeats(app, event.id, customer.auth, [seats[0].id]);
    const checkout = await createBooking(app, customer.auth, hold.id);

    const captured = await simulateCapturedPayment(app, customer.auth, checkout.booking.id);
    const verified = await verifyCapturedPayment(app, customer.auth, captured);
    expect(verified.outcome).toBe('CONFIRMED');

    const again = await request(app)
      .post('/api/v1/bookings')
      .set('Authorization', customer.auth)
      .send({ holdId: hold.id })
      .expect(200);

    // The existing booking is returned with no active checkout session.
    expect(again.body.data.booking.id).toBe(checkout.booking.id);
    expect(again.body.data.booking.status).toBe('CONFIRMED');
    expect(again.body.data.checkout).toBeNull();
  });
});
