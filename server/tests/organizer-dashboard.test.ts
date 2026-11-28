import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { prisma } from '../src/lib/prisma';
import { resetDatabase } from './helpers/db';
import { createBooking, createConfirmedBooking, holdSeats } from './helpers/bookings';
import { createPublishedEvent, createTestUser } from './helpers/events';

async function seatsFor(eventId: string) {
  return prisma.seat.findMany({
    where: { eventId },
    orderBy: [{ rowLabel: 'asc' }, { seatNumber: 'asc' }],
  });
}

describe('organizer dashboard analytics', () => {
  const app = createApp();

  beforeEach(async () => {
    await resetDatabase();
  });

  it('reports real bookings, seats, redemptions, and captured revenue', async () => {
    const organizer = await createTestUser('ORGANIZER');
    const customer = await createTestUser('CUSTOMER');
    const event = await createPublishedEvent(organizer.user.id, {
      title: 'Dashboard Night',
      priceMinor: 50_000,
      rowCount: 2,
      seatsPerRow: 2,
    });
    const seats = await seatsFor(event.id);

    const confirmed = await createConfirmedBooking(app, customer.auth, event.id, [
      seats[0].id,
      seats[1].id,
    ]);
    expect(confirmed.verified.outcome).toBe('CONFIRMED');

    // A pending checkout must be visible without inflating sold seats/revenue.
    const pendingHold = await holdSeats(app, event.id, customer.auth, [seats[2].id]);
    await createBooking(app, customer.auth, pendingHold.id);

    const ticket = confirmed.verified.booking.tickets[0];
    const ticketDetail = await request(app)
      .get(`/api/v1/tickets/${ticket.id}`)
      .set('Authorization', customer.auth)
      .expect(200);

    await request(app)
      .post('/api/v1/tickets/verify')
      .set('Authorization', organizer.auth)
      .send({ token: ticketDetail.body.data.ticket.qrToken, redeem: true })
      .expect(200);

    const dashboardResponse = await request(app)
      .get('/api/v1/organizer/dashboard')
      .set('Authorization', organizer.auth)
      .expect(200);

    const dashboard = dashboardResponse.body.data.dashboard;
    expect(dashboard.totals).toMatchObject({
      eventCount: 1,
      publishedEvents: 1,
      upcomingEvents: 1,
      capacity: 4,
      seatsSold: 2,
      confirmedBookings: 1,
      pendingBookings: 1,
      reviewBookings: 0,
      ticketsIssued: 2,
      ticketsRedeemed: 1,
      revenueMinor: 100_000,
      currency: 'INR',
    });
    expect(dashboard.events).toHaveLength(1);
    expect(dashboard.events[0]).toMatchObject({
      id: event.id,
      title: 'Dashboard Night',
      capacity: 4,
      seatsSold: 2,
      sellThroughPct: 50,
      revenueMinor: 100_000,
    });
    expect(dashboard.recentBookings).toHaveLength(2);
    expect(dashboard.recentBookings[0].customerName).toBeTruthy();

    const analyticsResponse = await request(app)
      .get(`/api/v1/organizer/events/${event.id}/analytics`)
      .set('Authorization', organizer.auth)
      .expect(200);

    const analytics = analyticsResponse.body.data.analytics;
    expect(analytics.summary).toMatchObject({
      capacity: 4,
      seatsSold: 2,
      confirmedBookings: 1,
      pendingBookings: 1,
      ticketsIssued: 2,
      ticketsRedeemed: 1,
      ticketsValid: 1,
      revenueMinor: 100_000,
      sellThroughPct: 50,
    });
    expect(analytics.sections).toHaveLength(1);
    expect(analytics.sections[0]).toMatchObject({
      seatCount: 4,
      sold: 2,
      available: 2,
      sellThroughPct: 50,
    });
    expect(analytics.bookings).toHaveLength(2);
    expect(analytics.attendees).toHaveLength(2);
    expect(
      analytics.attendees.filter((row: { status: string }) => row.status === 'REDEEMED'),
    ).toHaveLength(1);
    expect(analytics.event.id).toBe(event.id);
  });

  it('keeps analytics private to the owning organizer and role', async () => {
    const organizer = await createTestUser('ORGANIZER');
    const otherOrganizer = await createTestUser('ORGANIZER');
    const customer = await createTestUser('CUSTOMER');
    const event = await createPublishedEvent(organizer.user.id);

    await request(app)
      .get('/api/v1/organizer/dashboard')
      .set('Authorization', customer.auth)
      .expect(403);

    await request(app)
      .get(`/api/v1/organizer/events/${event.id}/analytics`)
      .set('Authorization', otherOrganizer.auth)
      .expect(404);

    const otherDashboard = await request(app)
      .get('/api/v1/organizer/dashboard')
      .set('Authorization', otherOrganizer.auth)
      .expect(200);
    expect(otherDashboard.body.data.dashboard.events).toHaveLength(0);
    expect(otherDashboard.body.data.dashboard.totals.eventCount).toBe(0);
  });
});
