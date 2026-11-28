import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { prisma } from '../src/lib/prisma';
import { resetDatabase } from './helpers/db';
import { createConfirmedBooking } from './helpers/bookings';
import { createPublishedEvent, createTestUser } from './helpers/events';

async function seatsFor(eventId: string) {
  return prisma.seat.findMany({
    where: { eventId },
    orderBy: [{ rowLabel: 'asc' }, { seatNumber: 'asc' }],
  });
}

function decodeTicketToken(token: string): unknown {
  const parts = token.split('.');
  expect(parts).toHaveLength(3);
  expect(parts[0]).toBe('v1');

  return JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
}

describe('QR tickets and redemption', () => {
  const app = createApp();

  beforeEach(async () => {
    await resetDatabase();
  });

  it('serves a signed QR token only to the customer, owning organizer, and admin', async () => {
    const organizer = await createTestUser('ORGANIZER');
    const otherOrganizer = await createTestUser('ORGANIZER');
    const admin = await createTestUser('ADMIN');
    const customer = await createTestUser('CUSTOMER');
    const otherCustomer = await createTestUser('CUSTOMER');
    const event = await createPublishedEvent(organizer.user.id, {
      rowCount: 1,
      seatsPerRow: 2,
    });
    const seats = await seatsFor(event.id);
    const { checkout, verified } = await createConfirmedBooking(app, customer.auth, event.id, [
      seats[0].id,
      seats[1].id,
    ]);

    expect(verified.booking.tickets).toHaveLength(2);
    const ticket = verified.booking.tickets[0];

    const response = await request(app)
      .get(`/api/v1/tickets/${ticket.id}`)
      .set('Authorization', customer.auth)
      .expect(200);

    const detail = response.body.data.ticket;
    expect(detail.id).toBe(ticket.id);
    expect(detail.bookingReference).toBe(checkout.booking.reference);
    expect(detail.event.id).toBe(event.id);
    expect(detail.qrVersion).toBe(1);
    expect(detail.qrToken).toBe(detail.qrPayload);
    expect(decodeTicketToken(detail.qrToken)).toEqual({
      v: 1,
      t: ticket.id,
      q: 1,
    });
    expect(detail.qrToken).not.toContain(customer.user.email);
    expect(detail.qrToken).not.toContain(customer.user.name);

    await request(app)
      .get(`/api/v1/tickets/${ticket.id}`)
      .set('Authorization', otherCustomer.auth)
      .expect(404);

    await request(app)
      .get(`/api/v1/tickets/${ticket.id}`)
      .set('Authorization', otherOrganizer.auth)
      .expect(404);

    await request(app)
      .get(`/api/v1/tickets/${ticket.id}`)
      .set('Authorization', organizer.auth)
      .expect(200);

    await request(app)
      .get(`/api/v1/tickets/${ticket.id}`)
      .set('Authorization', admin.auth)
      .expect(200);

    await request(app).get(`/api/v1/tickets/${ticket.id}`).expect(401);
  });

  it('verifies a valid ticket and redeems it exactly once', async () => {
    const organizer = await createTestUser('ORGANIZER');
    const customer = await createTestUser('CUSTOMER');
    const event = await createPublishedEvent(organizer.user.id, { rowCount: 1, seatsPerRow: 2 });
    const seats = await seatsFor(event.id);
    const { verified } = await createConfirmedBooking(app, customer.auth, event.id, [seats[0].id]);
    const ticket = verified.booking.tickets[0];

    const detail = await request(app)
      .get(`/api/v1/tickets/${ticket.id}`)
      .set('Authorization', customer.auth)
      .expect(200);
    const token = detail.body.data.ticket.qrToken as string;

    const check = await request(app)
      .post('/api/v1/tickets/verify')
      .set('Authorization', organizer.auth)
      .send({ token, redeem: false })
      .expect(200);
    expect(check.body.data).toMatchObject({
      valid: true,
      redeemedNow: false,
      alreadyRedeemed: false,
    });
    expect(check.body.data.ticket.status).toBe('VALID');

    const redeemed = await request(app)
      .post('/api/v1/tickets/verify')
      .set('Authorization', organizer.auth)
      .send({ token, redeem: true })
      .expect(200);
    expect(redeemed.body.data).toMatchObject({
      valid: true,
      redeemedNow: true,
      alreadyRedeemed: false,
    });
    expect(redeemed.body.data.ticket.status).toBe('REDEEMED');
    expect(redeemed.body.data.ticket.redeemedAt).toEqual(expect.any(String));

    const repeated = await request(app)
      .post('/api/v1/tickets/verify')
      .set('Authorization', organizer.auth)
      .send({ token, redeem: true })
      .expect(200);
    expect(repeated.body.data).toMatchObject({
      valid: true,
      redeemedNow: false,
      alreadyRedeemed: true,
    });

    const stored = await prisma.ticket.findUniqueOrThrow({ where: { id: ticket.id } });
    expect(stored.status).toBe('REDEEMED');
    expect(stored.redeemedById).toBe(organizer.user.id);
    expect(stored.redeemedAt).not.toBeNull();
  });

  it('rejects verification from customers and non-owning organizers', async () => {
    const organizer = await createTestUser('ORGANIZER');
    const otherOrganizer = await createTestUser('ORGANIZER');
    const customer = await createTestUser('CUSTOMER');
    const event = await createPublishedEvent(organizer.user.id, { rowCount: 1, seatsPerRow: 2 });
    const seats = await seatsFor(event.id);
    const { verified } = await createConfirmedBooking(app, customer.auth, event.id, [seats[0].id]);
    const ticket = verified.booking.tickets[0];

    const detail = await request(app)
      .get(`/api/v1/tickets/${ticket.id}`)
      .set('Authorization', customer.auth)
      .expect(200);
    const token = detail.body.data.ticket.qrToken as string;

    const customerAttempt = await request(app)
      .post('/api/v1/tickets/verify')
      .set('Authorization', customer.auth)
      .send({ token })
      .expect(403);
    expect(customerAttempt.body.error.code).toBe('FORBIDDEN');

    const otherAttempt = await request(app)
      .post('/api/v1/tickets/verify')
      .set('Authorization', otherOrganizer.auth)
      .send({ token })
      .expect(403);
    expect(otherAttempt.body.error.code).toBe('FORBIDDEN');

    await request(app).post('/api/v1/tickets/verify').send({ token }).expect(401);

    const stored = await prisma.ticket.findUniqueOrThrow({ where: { id: ticket.id } });
    expect(stored.status).toBe('VALID');
  });

  it('redeems safely under concurrent scans', async () => {
    const organizer = await createTestUser('ORGANIZER');
    const customer = await createTestUser('CUSTOMER');
    const event = await createPublishedEvent(organizer.user.id, { rowCount: 1, seatsPerRow: 2 });
    const seats = await seatsFor(event.id);
    const { verified } = await createConfirmedBooking(app, customer.auth, event.id, [seats[0].id]);
    const ticket = verified.booking.tickets[0];

    const detail = await request(app)
      .get(`/api/v1/tickets/${ticket.id}`)
      .set('Authorization', customer.auth)
      .expect(200);
    const token = detail.body.data.ticket.qrToken as string;

    const [first, second] = await Promise.all([
      request(app)
        .post('/api/v1/tickets/verify')
        .set('Authorization', organizer.auth)
        .send({ token, redeem: true }),
      request(app)
        .post('/api/v1/tickets/verify')
        .set('Authorization', organizer.auth)
        .send({ token, redeem: true }),
    ]);

    expect([first.status, second.status]).toEqual([200, 200]);
    expect([first.body.data.redeemedNow, second.body.data.redeemedNow].sort()).toEqual([
      false,
      true,
    ]);

    const stored = await prisma.ticket.findUniqueOrThrow({ where: { id: ticket.id } });
    expect(stored.status).toBe('REDEEMED');
    expect(await prisma.ticket.count({ where: { status: 'REDEEMED' } })).toBe(1);
  });

  it('rejects tampered, stale-version, voided, and unconfirmed tickets', async () => {
    const organizer = await createTestUser('ORGANIZER');
    const customer = await createTestUser('CUSTOMER');
    const event = await createPublishedEvent(organizer.user.id, { rowCount: 1, seatsPerRow: 2 });
    const seats = await seatsFor(event.id);
    const { verified } = await createConfirmedBooking(app, customer.auth, event.id, [seats[0].id]);
    const ticket = verified.booking.tickets[0];

    const detail = await request(app)
      .get(`/api/v1/tickets/${ticket.id}`)
      .set('Authorization', customer.auth)
      .expect(200);
    const token = detail.body.data.ticket.qrToken as string;

    const [prefix, payload, signature] = token.split('.');
    const badSignature = `${prefix}.${payload}.${signature.slice(0, -1)}${
      signature.endsWith('a') ? 'b' : 'a'
    }`;
    const forged = await request(app)
      .post('/api/v1/tickets/verify')
      .set('Authorization', organizer.auth)
      .send({ token: badSignature })
      .expect(422);
    expect(forged.body.error.code).toBe('VALIDATION_ERROR');

    const decoded = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      v: number;
      t: string;
      q: number;
    };
    decoded.t = randomUUID();
    const forgedPayload = `${prefix}.${Buffer.from(JSON.stringify(decoded)).toString('base64url')}.${signature}`;
    await request(app)
      .post('/api/v1/tickets/verify')
      .set('Authorization', organizer.auth)
      .send({ token: forgedPayload })
      .expect(422);

    await request(app)
      .post('/api/v1/tickets/verify')
      .set('Authorization', organizer.auth)
      .send({ token: 'not-a-ticket-token-that-is-long-enough' })
      .expect(422);

    await prisma.ticket.update({ where: { id: ticket.id }, data: { qrVersion: 2 } });

    const stale = await request(app)
      .post('/api/v1/tickets/verify')
      .set('Authorization', organizer.auth)
      .send({ token })
      .expect(409);
    expect(stale.body.error.code).toBe('TICKET_REISSUED');

    const reissued = await request(app)
      .get(`/api/v1/tickets/${ticket.id}`)
      .set('Authorization', customer.auth)
      .expect(200);
    const reissuedToken = reissued.body.data.ticket.qrToken as string;
    expect(reissued.body.data.ticket.qrVersion).toBe(2);

    await request(app)
      .post('/api/v1/tickets/verify')
      .set('Authorization', organizer.auth)
      .send({ token: reissuedToken })
      .expect(200);

    await prisma.ticket.update({ where: { id: ticket.id }, data: { status: 'VOID' } });
    const voided = await request(app)
      .post('/api/v1/tickets/verify')
      .set('Authorization', organizer.auth)
      .send({ token: reissuedToken })
      .expect(409);
    expect(voided.body.error.code).toBe('TICKET_VOID');

    await prisma.ticket.update({ where: { id: ticket.id }, data: { status: 'VALID' } });
    await prisma.booking.update({
      where: { id: verified.booking.id },
      data: { status: 'PAYMENT_REVIEW' },
    });
    const unconfirmed = await request(app)
      .post('/api/v1/tickets/verify')
      .set('Authorization', organizer.auth)
      .send({ token: reissuedToken })
      .expect(409);
    expect(unconfirmed.body.error.code).toBe('TICKET_INVALID');
  });
});
