import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { prisma } from '../src/lib/prisma';
import { redis } from '../src/lib/redis';
import { holdKey } from '../src/modules/seats/seat.constants';
import { resetDatabase } from './helpers/db';
import { createBooking, holdSeats } from './helpers/bookings';
import { createPublishedEvent, createTestUser } from './helpers/events';
import { sendWebhook, signWebhook, webhookBody } from './helpers/webhooks';

async function seatsFor(eventId: string) {
  return prisma.seat.findMany({
    where: { eventId },
    orderBy: [{ rowLabel: 'asc' }, { seatNumber: 'asc' }],
  });
}

describe('Razorpay webhook processing', () => {
  const app = createApp();

  beforeEach(async () => {
    await resetDatabase();
  });

  it('rejects missing or invalid signatures and malformed JSON', async () => {
    const body = webhookBody('payment.captured', {
      paymentId: 'pay_webhook_invalid',
      orderId: 'order_webhook_invalid',
      amountMinor: 100_000,
    });

    const missing = await sendWebhook(app, body, { signature: '' });
    expect(missing.status).toBe(400);
    expect(missing.body.error.code).toBe('INVALID_WEBHOOK_SIGNATURE');

    const invalid = await sendWebhook(app, body, { signature: 'f'.repeat(64) });
    expect(invalid.status).toBe(400);
    expect(invalid.body.error.code).toBe('INVALID_WEBHOOK_SIGNATURE');

    const malformedBody = '{"event": "payment.captured"';
    const malformed = await sendWebhook(app, malformedBody, {
      signature: signWebhook(malformedBody),
    });
    expect(malformed.status).toBe(400);
    expect(malformed.body.error.code).toBe('INVALID_WEBHOOK_PAYLOAD');

    expect(await prisma.webhookEvent.count()).toBe(0);
  });

  it('confirms a captured payment and deduplicates a replay', async () => {
    const organizer = await createTestUser('ORGANIZER');
    const customer = await createTestUser('CUSTOMER');
    const event = await createPublishedEvent(organizer.user.id, {
      rowCount: 1,
      seatsPerRow: 2,
    });
    const seats = await seatsFor(event.id);
    const hold = await holdSeats(app, event.id, customer.auth, [seats[0].id, seats[1].id]);
    const checkout = await createBooking(app, customer.auth, hold.id);
    const body = webhookBody('payment.captured', {
      paymentId: 'pay_webhook_confirm_1',
      orderId: checkout.checkout!.orderId,
      amountMinor: checkout.booking.amountMinor,
      method: 'upi',
    });

    const first = await sendWebhook(app, body, { eventId: 'evt_confirm_1' }).expect(200);
    expect(first.body.data).toMatchObject({
      received: true,
      duplicate: false,
      result: 'payment_confirmed',
    });

    const booking = await prisma.booking.findUniqueOrThrow({
      where: { id: checkout.booking.id },
    });
    expect(booking.status).toBe('CONFIRMED');

    const payment = await prisma.payment.findUniqueOrThrow({
      where: { bookingId: booking.id },
    });
    expect(payment.status).toBe('CAPTURED');
    expect(payment.providerPaymentId).toBe('pay_webhook_confirm_1');
    expect(payment.method).toBe('upi');
    expect(await prisma.seatAllocation.count({ where: { bookingId: booking.id } })).toBe(2);
    expect(await prisma.ticket.count({ where: { bookingId: booking.id } })).toBe(2);
    expect(await redis.exists(holdKey(hold.id))).toBe(0);

    const stored = await prisma.webhookEvent.findUniqueOrThrow({
      where: { providerEventId: 'evt_confirm_1' },
    });
    expect(stored.status).toBe('PROCESSED');
    expect(stored.attempts).toBe(1);
    expect(stored.processedAt).not.toBeNull();

    const replay = await sendWebhook(app, body, { eventId: 'evt_confirm_1' }).expect(200);
    expect(replay.body.data).toMatchObject({
      duplicate: true,
      result: 'already_processed',
    });
    expect(await prisma.ticket.count()).toBe(2);
    expect(await prisma.seatAllocation.count()).toBe(2);

    const afterReplay = await prisma.webhookEvent.findUniqueOrThrow({
      where: { providerEventId: 'evt_confirm_1' },
    });
    expect(afterReplay.attempts).toBe(1);
  });

  it('records a failed event and processes it successfully on retry', async () => {
    const organizer = await createTestUser('ORGANIZER');
    const customer = await createTestUser('CUSTOMER');
    const event = await createPublishedEvent(organizer.user.id, { rowCount: 1, seatsPerRow: 2 });
    const seats = await seatsFor(event.id);
    const hold = await holdSeats(app, event.id, customer.auth, [seats[0].id]);
    const checkout = await createBooking(app, customer.auth, hold.id);

    const failingBody = webhookBody('payment.captured', {
      paymentId: 'pay_webhook_retry_1',
      orderId: 'order_missing_for_retry',
      amountMinor: checkout.booking.amountMinor,
    });

    const failed = await sendWebhook(app, failingBody, { eventId: 'evt_retry_1' });
    expect(failed.status).toBe(503);
    expect(failed.body.error.code).toBe('SERVICE_UNAVAILABLE');

    const failedEvent = await prisma.webhookEvent.findUniqueOrThrow({
      where: { providerEventId: 'evt_retry_1' },
    });
    expect(failedEvent.status).toBe('FAILED');
    expect(failedEvent.attempts).toBe(1);
    expect(failedEvent.error).toContain('Payment order not found');
    expect(
      (await prisma.booking.findUniqueOrThrow({ where: { id: checkout.booking.id } })).status,
    ).toBe('PENDING_PAYMENT');

    const recoveredBody = webhookBody('payment.captured', {
      paymentId: 'pay_webhook_retry_1',
      orderId: checkout.checkout!.orderId,
      amountMinor: checkout.booking.amountMinor,
    });

    const recovered = await sendWebhook(app, recoveredBody, { eventId: 'evt_retry_1' }).expect(200);
    expect(recovered.body.data).toMatchObject({
      duplicate: false,
      result: 'payment_confirmed',
    });

    const processedEvent = await prisma.webhookEvent.findUniqueOrThrow({
      where: { providerEventId: 'evt_retry_1' },
    });
    expect(processedEvent.status).toBe('PROCESSED');
    expect(processedEvent.attempts).toBe(2);
    expect(processedEvent.error).toBeNull();
    expect(processedEvent.processedAt).not.toBeNull();
    expect(await prisma.ticket.count()).toBe(1);
  });

  it('flags a captured webhook with a mismatched amount for refund review', async () => {
    const organizer = await createTestUser('ORGANIZER');
    const customer = await createTestUser('CUSTOMER');
    const event = await createPublishedEvent(organizer.user.id, { rowCount: 1, seatsPerRow: 2 });
    const seats = await seatsFor(event.id);
    const hold = await holdSeats(app, event.id, customer.auth, [seats[0].id]);
    const checkout = await createBooking(app, customer.auth, hold.id);

    const body = webhookBody('payment.captured', {
      paymentId: 'pay_webhook_amount_mismatch',
      orderId: checkout.checkout!.orderId,
      amountMinor: checkout.booking.amountMinor - 1,
    });

    const response = await sendWebhook(app, body, { eventId: 'evt_amount_mismatch' }).expect(200);
    expect(response.body.data.result).toBe('payment_review');

    const booking = await prisma.booking.findUniqueOrThrow({
      where: { id: checkout.booking.id },
    });
    expect(booking.status).toBe('PAYMENT_REVIEW');

    const payment = await prisma.payment.findUniqueOrThrow({
      where: { bookingId: booking.id },
    });
    expect(payment.status).toBe('REFUND_REQUIRED');
    expect(await prisma.seatAllocation.count()).toBe(0);
    expect(await prisma.ticket.count()).toBe(0);
    expect(await redis.exists(holdKey(hold.id))).toBe(0);

    const webhook = await prisma.webhookEvent.findUniqueOrThrow({
      where: { providerEventId: 'evt_amount_mismatch' },
    });
    expect(webhook.status).toBe('PROCESSED');
  });

  it('does not issue tickets for a late captured payment', async () => {
    const organizer = await createTestUser('ORGANIZER');
    const customer = await createTestUser('CUSTOMER');
    const event = await createPublishedEvent(organizer.user.id, { rowCount: 1, seatsPerRow: 2 });
    const seats = await seatsFor(event.id);
    const hold = await holdSeats(app, event.id, customer.auth, [seats[0].id]);
    const checkout = await createBooking(app, customer.auth, hold.id);

    await prisma.booking.update({
      where: { id: checkout.booking.id },
      data: { status: 'EXPIRED', expiresAt: new Date(Date.now() - 60_000) },
    });
    await prisma.bookingSeat.updateMany({
      where: { bookingId: checkout.booking.id },
      data: { status: 'RELEASED' },
    });

    const body = webhookBody('payment.captured', {
      paymentId: 'pay_webhook_late_1',
      orderId: checkout.checkout!.orderId,
      amountMinor: checkout.booking.amountMinor,
    });

    const response = await sendWebhook(app, body, { eventId: 'evt_late_1' }).expect(200);
    expect(response.body.data.result).toBe('payment_review');

    const booking = await prisma.booking.findUniqueOrThrow({
      where: { id: checkout.booking.id },
    });
    expect(booking.status).toBe('PAYMENT_REVIEW');

    const payment = await prisma.payment.findUniqueOrThrow({
      where: { bookingId: booking.id },
    });
    expect(payment.status).toBe('REFUND_REQUIRED');
    expect(await prisma.seatAllocation.count()).toBe(0);
    expect(await prisma.ticket.count()).toBe(0);
  });

  it('handles authorized then failed then captured payment events', async () => {
    const organizer = await createTestUser('ORGANIZER');
    const customer = await createTestUser('CUSTOMER');
    const event = await createPublishedEvent(organizer.user.id, { rowCount: 1, seatsPerRow: 2 });
    const seats = await seatsFor(event.id);
    const hold = await holdSeats(app, event.id, customer.auth, [seats[0].id]);
    const checkout = await createBooking(app, customer.auth, hold.id);

    const base = {
      paymentId: 'pay_webhook_flow_1',
      orderId: checkout.checkout!.orderId,
      amountMinor: checkout.booking.amountMinor,
    };

    const authorizedBody = webhookBody('payment.authorized', {
      ...base,
      status: 'authorized',
    });
    const authorized = await sendWebhook(app, authorizedBody, {
      eventId: 'evt_authorized_1',
    }).expect(200);
    expect(authorized.body.data.result).toBe('payment_authorized');
    expect(
      (await prisma.payment.findUniqueOrThrow({ where: { bookingId: checkout.booking.id } }))
        .status,
    ).toBe('AUTHORIZED');

    const failedBody = webhookBody('payment.failed', { ...base, status: 'failed' });
    const failed = await sendWebhook(app, failedBody, { eventId: 'evt_failed_1' }).expect(200);
    expect(failed.body.data.result).toBe('payment_failed');
    expect(
      (await prisma.payment.findUniqueOrThrow({ where: { bookingId: checkout.booking.id } }))
        .status,
    ).toBe('FAILED');
    expect(
      (await prisma.booking.findUniqueOrThrow({ where: { id: checkout.booking.id } })).status,
    ).toBe('PENDING_PAYMENT');

    const capturedBody = webhookBody('payment.captured', base);
    const captured = await sendWebhook(app, capturedBody, {
      eventId: 'evt_captured_1',
    }).expect(200);
    expect(captured.body.data.result).toBe('payment_confirmed');
    expect(
      (await prisma.booking.findUniqueOrThrow({ where: { id: checkout.booking.id } })).status,
    ).toBe('CONFIRMED');
    expect(await prisma.ticket.count()).toBe(1);
  });

  it('deduplicates identical payloads when the provider omits an event id', async () => {
    const organizer = await createTestUser('ORGANIZER');
    const customer = await createTestUser('CUSTOMER');
    const event = await createPublishedEvent(organizer.user.id, { rowCount: 1, seatsPerRow: 2 });
    const seats = await seatsFor(event.id);
    const hold = await holdSeats(app, event.id, customer.auth, [seats[0].id]);
    const checkout = await createBooking(app, customer.auth, hold.id);

    const body = webhookBody('payment.captured', {
      paymentId: 'pay_webhook_hash_1',
      orderId: checkout.checkout!.orderId,
      amountMinor: checkout.booking.amountMinor,
    });

    const first = await sendWebhook(app, body).expect(200);
    expect(first.body.data.duplicate).toBe(false);

    const second = await sendWebhook(app, body).expect(200);
    expect(second.body.data).toMatchObject({
      duplicate: true,
      result: 'already_processed',
    });

    const events = await prisma.webhookEvent.findMany();
    expect(events).toHaveLength(1);
    expect(events[0].providerEventId).toMatch(/^payload:[a-f0-9]{64}$/);
    expect(await prisma.ticket.count()).toBe(1);
  });

  it('acknowledges unknown event types without changing bookings', async () => {
    const organizer = await createTestUser('ORGANIZER');
    const customer = await createTestUser('CUSTOMER');
    const event = await createPublishedEvent(organizer.user.id, { rowCount: 1, seatsPerRow: 2 });
    const seats = await seatsFor(event.id);
    const hold = await holdSeats(app, event.id, customer.auth, [seats[0].id]);
    const checkout = await createBooking(app, customer.auth, hold.id);

    const body = JSON.stringify({
      event: 'refund.created',
      payload: {
        payment: {
          entity: {
            id: 'pay_unknown',
            order_id: checkout.checkout!.orderId,
            amount: checkout.booking.amountMinor,
            currency: 'INR',
            status: 'captured',
          },
        },
      },
    });

    const response = await sendWebhook(app, body, { eventId: 'evt_unknown_1' }).expect(200);
    expect(response.body.data.result).toBe('ignored');
    expect(
      (await prisma.booking.findUniqueOrThrow({ where: { id: checkout.booking.id } })).status,
    ).toBe('PENDING_PAYMENT');
  });
});
