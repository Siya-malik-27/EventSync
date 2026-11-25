import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { prisma } from '../src/lib/prisma';
import { resetDatabase } from './helpers/db';
import {
  createBooking,
  createConfirmedBooking,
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

async function createReviewPayment(
  app: ReturnType<typeof createApp>,
  customerAuth: string,
  eventId: string,
  seatId: string,
) {
  const hold = await holdSeats(app, eventId, customerAuth, [seatId]);
  const checkout = await createBooking(app, customerAuth, hold.id);
  const captured = await simulateCapturedPayment(app, customerAuth, checkout.booking.id);

  // Force the booking to expire after the provider captured money.
  await prisma.booking.update({
    where: { id: checkout.booking.id },
    data: { expiresAt: new Date(Date.now() - 1_000) },
  });

  const verified = await verifyCapturedPayment(app, customerAuth, captured);
  expect(verified.outcome).toBe('PAYMENT_REVIEW');

  const payment = await prisma.payment.findUniqueOrThrow({
    where: { bookingId: checkout.booking.id },
  });

  return { checkout, payment };
}

describe('admin dashboards and moderation', () => {
  const app = createApp();

  beforeEach(async () => {
    await resetDatabase();
  });

  it('returns real platform totals and enforces fresh admin authorization', async () => {
    const admin = await createTestUser('ADMIN');
    const organizer = await createTestUser('ORGANIZER');
    const customer = await createTestUser('CUSTOMER');
    const event = await createPublishedEvent(organizer.user.id, { priceMinor: 125_000 });
    const seats = await seatsFor(event.id);
    await createConfirmedBooking(app, customer.auth, event.id, [seats[0].id]);

    const response = await request(app)
      .get('/api/v1/admin/overview')
      .set('Authorization', admin.auth)
      .expect(200);

    expect(response.body.data).toMatchObject({
      users: { total: 3, customers: 1, organizers: 1, admins: 1 },
      events: { total: 1, published: 1, upcoming: 1 },
      bookings: { total: 1, confirmed: 1 },
      payments: { capturedMinor: 125_000, capturedCount: 1 },
      tickets: { issued: 1, valid: 1, redeemed: 0 },
      reviews: { open: 0 },
    });

    await request(app)
      .get('/api/v1/admin/overview')
      .set('Authorization', customer.auth)
      .expect(403);

    await request(app).get('/api/v1/admin/overview').expect(401);

    const users = await request(app)
      .get('/api/v1/admin/users?q=customer&role=CUSTOMER')
      .set('Authorization', admin.auth)
      .expect(200);
    expect(users.body.data.total).toBe(1);
    expect(users.body.data.users[0].id).toBe(customer.user.id);

    const demoted = await createTestUser('ADMIN');
    await request(app)
      .patch(`/api/v1/admin/users/${demoted.user.id}/role`)
      .set('Authorization', admin.auth)
      .send({ role: 'CUSTOMER', note: 'Access cleanup' })
      .expect(200);

    await request(app)
      .get('/api/v1/admin/overview')
      .set('Authorization', demoted.auth)
      .expect(403);

    await request(app)
      .patch(`/api/v1/admin/users/${admin.user.id}/role`)
      .set('Authorization', admin.auth)
      .send({ role: 'CUSTOMER' })
      .expect(409);
  });

  it('moderates events, cancels pending bookings, and writes an audit trail', async () => {
    const admin = await createTestUser('ADMIN');
    const organizer = await createTestUser('ORGANIZER');
    const customer = await createTestUser('CUSTOMER');
    const event = await createPublishedEvent(organizer.user.id, {
      rowCount: 2,
      seatsPerRow: 2,
    });
    const seats = await seatsFor(event.id);
    const pendingHold = await holdSeats(app, event.id, customer.auth, [seats[0].id]);
    const pending = await createBooking(app, customer.auth, pendingHold.id);

    const events = await request(app)
      .get('/api/v1/admin/events?q=Published')
      .set('Authorization', admin.auth)
      .expect(200);
    expect(events.body.data.total).toBe(1);

    await request(app)
      .post(`/api/v1/admin/events/${event.id}/moderate`)
      .set('Authorization', admin.auth)
      .send({ action: 'unpublish', note: 'Policy check' })
      .expect(200);

    let stored = await prisma.event.findUniqueOrThrow({ where: { id: event.id } });
    expect(stored.status).toBe('UNPUBLISHED');

    await request(app)
      .post(`/api/v1/admin/events/${event.id}/moderate`)
      .set('Authorization', admin.auth)
      .send({ action: 'restore' })
      .expect(200);
    stored = await prisma.event.findUniqueOrThrow({ where: { id: event.id } });
    expect(stored.status).toBe('PUBLISHED');

    await request(app)
      .post(`/api/v1/admin/events/${event.id}/moderate`)
      .set('Authorization', admin.auth)
      .send({ action: 'archive' })
      .expect(200);
    stored = await prisma.event.findUniqueOrThrow({ where: { id: event.id } });
    expect(stored.status).toBe('ARCHIVED');

    const bookingList = await request(app)
      .get('/api/v1/admin/bookings?status=PENDING_PAYMENT')
      .set('Authorization', admin.auth)
      .expect(200);
    expect(bookingList.body.data.total).toBe(1);
    expect(bookingList.body.data.bookings[0].id).toBe(pending.booking.id);

    await request(app)
      .post(`/api/v1/admin/bookings/${pending.booking.id}/cancel`)
      .set('Authorization', admin.auth)
      .send({ reason: 'Suspicious checkout' })
      .expect(200);

    const cancelled = await prisma.booking.findUniqueOrThrow({
      where: { id: pending.booking.id },
      include: { seats: true },
    });
    expect(cancelled.status).toBe('CANCELLED');
    expect(cancelled.seats.every((seat) => seat.status === 'RELEASED')).toBe(true);

    const detail = await request(app)
      .get(`/api/v1/admin/bookings/${pending.booking.id}`)
      .set('Authorization', admin.auth)
      .expect(200);
    expect(detail.body.data.booking.audit[0].action).toBe('BOOKING_CANCELLED');

    const eventAudit = await prisma.auditLog.findMany({
      where: { entityType: 'EVENT', entityId: event.id },
      orderBy: { createdAt: 'asc' },
    });
    expect(eventAudit.map((row) => row.action)).toEqual([
      'EVENT_MODERATED',
      'EVENT_MODERATED',
      'EVENT_MODERATED',
    ]);

    await request(app)
      .post(`/api/v1/admin/events/${event.id}/moderate`)
      .set('Authorization', customer.auth)
      .send({ action: 'archive' })
      .expect(403);
  });
});

describe('admin payment review workflow', () => {
  const app = createApp();

  beforeEach(async () => {
    await resetDatabase();
  });

  it('requires provider-confirmed refunds before closing a review', async () => {
    const admin = await createTestUser('ADMIN');
    const organizer = await createTestUser('ORGANIZER');
    const customer = await createTestUser('CUSTOMER');
    const event = await createPublishedEvent(organizer.user.id, { priceMinor: 90_000 });
    const seats = await seatsFor(event.id);
    const { checkout, payment } = await createReviewPayment(
      app,
      customer.auth,
      event.id,
      seats[0].id,
    );

    const queue = await request(app)
      .get('/api/v1/admin/payment-reviews?state=OPEN')
      .set('Authorization', admin.auth)
      .expect(200);
    expect(queue.body.data.total).toBe(1);
    expect(queue.body.data.reviews[0].payment.id).toBe(payment.id);
    expect(queue.body.data.reviews[0].payment.status).toBe('REFUND_REQUIRED');
    expect(queue.body.data.reviews[0].booking.id).toBe(checkout.booking.id);

    await request(app)
      .post(`/api/v1/admin/payment-reviews/${payment.id}/refund/verify`)
      .set('Authorization', admin.auth)
      .expect(409);

    const recheck = await request(app)
      .post(`/api/v1/admin/payment-reviews/${payment.id}/recheck`)
      .set('Authorization', admin.auth)
      .expect(200);
    expect(recheck.body.data.providerPaymentStatus).toBe('captured');
    expect(recheck.body.data.review.payment.status).toBe('REFUND_REQUIRED');

    const refund = await request(app)
      .post(`/api/v1/admin/payment-reviews/${payment.id}/refund`)
      .set('Authorization', admin.auth)
      .expect(200);
    expect(refund.body.data.refund.status).toBe('processed');
    expect(refund.body.data.refund.amountMinor).toBe(90_000);

    const verified = await request(app)
      .post(`/api/v1/admin/payment-reviews/${payment.id}/refund/verify`)
      .set('Authorization', admin.auth)
      .expect(200);
    expect(verified.body.data.refundVerified).toBe(true);
    expect(verified.body.data.review.payment.status).toBe('REFUNDED');
    expect(verified.body.data.review.payment.reviewResolvedAt).toEqual(expect.any(String));
    expect(verified.body.data.review.booking.status).toBe('CANCELLED');

    const stored = await prisma.payment.findUniqueOrThrow({ where: { id: payment.id } });
    expect(stored.status).toBe('REFUNDED');
    expect(stored.refundedAt).not.toBeNull();
    expect(stored.refundProviderId).toBeTruthy();

    const booking = await prisma.booking.findUniqueOrThrow({
      where: { id: checkout.booking.id },
    });
    expect(booking.status).toBe('CANCELLED');

    const audit = await prisma.auditLog.findMany({
      where: { entityType: 'PAYMENT', entityId: payment.id },
      orderBy: { createdAt: 'asc' },
    });
    expect(audit.map((row) => row.action)).toEqual([
      'PAYMENT_REVIEW_RECHECKED',
      'PAYMENT_REFUND_INITIATED',
      'PAYMENT_REFUND_VERIFIED',
    ]);

    const resolved = await request(app)
      .get('/api/v1/admin/payment-reviews?state=RESOLVED')
      .set('Authorization', admin.auth)
      .expect(200);
    expect(resolved.body.data.total).toBe(1);
    expect(resolved.body.data.reviews[0].payment.status).toBe('REFUNDED');

    const overview = await request(app)
      .get('/api/v1/admin/overview')
      .set('Authorization', admin.auth)
      .expect(200);
    expect(overview.body.data.payments.refundedMinor).toBe(90_000);
    expect(overview.body.data.reviews.open).toBe(0);

    await request(app)
      .post(`/api/v1/admin/payment-reviews/${payment.id}/refund`)
      .set('Authorization', customer.auth)
      .expect(403);
  });
});
