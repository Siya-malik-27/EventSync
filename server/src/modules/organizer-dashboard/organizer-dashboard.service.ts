import type {
  OrganizerAttendee,
  OrganizerBookingRow,
  OrganizerDashboard,
  OrganizerDashboardResponse,
  OrganizerEventAnalyticsResponse,
  OrganizerEventPerformance,
  OrganizerMetrics,
  OrganizerSectionPerformance,
} from '@eventsync/shared';
import { notFound } from '../../lib/errors';
import { prisma } from '../../lib/prisma';

type EventStatsRow = {
  eventId: string;
  confirmedBookings: number;
  pendingBookings: number;
  reviewBookings: number;
  seatsSold: number;
  ticketsIssued: number;
  ticketsValid: number;
  ticketsRedeemed: number;
  revenueMinor: number;
};

const EMPTY_STATS: Omit<EventStatsRow, 'eventId'> = {
  confirmedBookings: 0,
  pendingBookings: 0,
  reviewBookings: 0,
  seatsSold: 0,
  ticketsIssued: 0,
  ticketsValid: 0,
  ticketsRedeemed: 0,
  revenueMinor: 0,
};

/**
 * One parameterised aggregate keeps per-event dashboard numbers consistent and
 * avoids an N+1 query for every event card.
 */
async function eventStats(eventIds: string[]): Promise<Map<string, EventStatsRow>> {
  if (eventIds.length === 0) return new Map();

  const rows = await prisma.$queryRaw<EventStatsRow[]>`
    SELECT
      e."id" AS "eventId",
      (SELECT COUNT(*)::int FROM "Booking" b WHERE b."eventId" = e."id" AND b."status" = 'CONFIRMED') AS "confirmedBookings",
      (SELECT COUNT(*)::int FROM "Booking" b WHERE b."eventId" = e."id" AND b."status" = 'PENDING_PAYMENT') AS "pendingBookings",
      (SELECT COUNT(*)::int FROM "Booking" b WHERE b."eventId" = e."id" AND b."status" = 'PAYMENT_REVIEW') AS "reviewBookings",
      (SELECT COUNT(*)::int FROM "BookingSeat" bs JOIN "Booking" b ON b."id" = bs."bookingId" WHERE b."eventId" = e."id" AND bs."status" = 'CONFIRMED') AS "seatsSold",
      (SELECT COUNT(*)::int FROM "Ticket" t WHERE t."eventId" = e."id" AND t."status" IN ('VALID', 'REDEEMED')) AS "ticketsIssued",
      (SELECT COUNT(*)::int FROM "Ticket" t WHERE t."eventId" = e."id" AND t."status" = 'VALID') AS "ticketsValid",
      (SELECT COUNT(*)::int FROM "Ticket" t WHERE t."eventId" = e."id" AND t."status" = 'REDEEMED') AS "ticketsRedeemed",
      (SELECT COALESCE(SUM(p."amountMinor"), 0)::int FROM "Payment" p JOIN "Booking" b ON b."id" = p."bookingId" WHERE b."eventId" = e."id" AND p."status" = 'CAPTURED') AS "revenueMinor"
    FROM "Event" e
    WHERE e."id" = ANY(${eventIds}::uuid[])
  `;

  return new Map(rows.map((row) => [row.eventId, row]));
}

const organizerEventInclude = {
  sections: {
    orderBy: { sortOrder: 'asc' as const },
    select: {
      id: true,
      name: true,
      priceMinor: true,
      currency: true,
      _count: { select: { seats: true } },
    },
  },
} as const;

function sellThrough(sold: number, capacity: number): number {
  if (capacity <= 0) return 0;
  return Math.round((sold / capacity) * 1_000) / 10;
}

function metricsFrom(row: EventStatsRow | undefined): OrganizerMetrics {
  const stats = row ?? { eventId: '', ...EMPTY_STATS };

  return {
    capacity: 0,
    seatsSold: stats.seatsSold,
    confirmedBookings: stats.confirmedBookings,
    pendingBookings: stats.pendingBookings,
    reviewBookings: stats.reviewBookings,
    ticketsIssued: stats.ticketsIssued,
    ticketsRedeemed: stats.ticketsRedeemed,
    revenueMinor: stats.revenueMinor,
    currency: 'INR',
  };
}

export async function getOrganizerDashboard(
  organizerId: string,
): Promise<OrganizerDashboardResponse> {
  const events = await prisma.event.findMany({
    where: { organizerId },
    include: organizerEventInclude,
    orderBy: [{ startsAt: 'asc' }, { createdAt: 'desc' }],
  });

  const ids = events.map((event) => event.id);
  const [stats, recentBookings] = await Promise.all([
    eventStats(ids),
    prisma.booking.findMany({
      where: { event: { organizerId } },
      orderBy: { createdAt: 'desc' },
      take: 10,
      include: {
        user: { select: { name: true } },
        event: { select: { id: true, title: true, currency: true } },
        seats: { select: { id: true } },
        payments: { take: 1, select: { status: true } },
      },
    }),
  ]);

  const now = Date.now();
  const performances: OrganizerEventPerformance[] = events.map((event) => {
    const row = stats.get(event.id);
    const capacity = event.sections.reduce((total, section) => total + section._count.seats, 0);
    const base = metricsFrom(row);

    return {
      ...base,
      capacity,
      currency: event.currency,
      id: event.id,
      title: event.title,
      status: event.status,
      startsAt: event.startsAt.toISOString(),
      city: event.city,
      imageUrl: event.imageUrl,
      sectionCount: event.sections.length,
      sellThroughPct: sellThrough(base.seatsSold, capacity),
    };
  });

  const totals = performances.reduce(
    (accumulator, event) => {
      accumulator.capacity += event.capacity;
      accumulator.seatsSold += event.seatsSold;
      accumulator.confirmedBookings += event.confirmedBookings;
      accumulator.pendingBookings += event.pendingBookings;
      accumulator.reviewBookings += event.reviewBookings;
      accumulator.ticketsIssued += event.ticketsIssued;
      accumulator.ticketsRedeemed += event.ticketsRedeemed;
      accumulator.revenueMinor += event.revenueMinor;
      return accumulator;
    },
    {
      capacity: 0,
      seatsSold: 0,
      confirmedBookings: 0,
      pendingBookings: 0,
      reviewBookings: 0,
      ticketsIssued: 0,
      ticketsRedeemed: 0,
      revenueMinor: 0,
      currency: events[0]?.currency ?? 'INR',
      eventCount: events.length,
      publishedEvents: events.filter((event) => event.status === 'PUBLISHED').length,
      upcomingEvents: events.filter(
        (event) => event.status === 'PUBLISHED' && event.startsAt.getTime() > now,
      ).length,
      ticketsValid: 0,
    },
  );

  totals.ticketsValid = events.reduce(
    (total, event) => total + (stats.get(event.id)?.ticketsValid ?? 0),
    0,
  );

  const dashboard: OrganizerDashboard = {
    generatedAt: new Date().toISOString(),
    currency: totals.currency,
    totals,
    events: performances,
    recentBookings: recentBookings.map((booking) => ({
      id: booking.id,
      reference: booking.reference,
      status: booking.status,
      amountMinor: booking.amountMinor,
      currency: booking.currency,
      createdAt: booking.createdAt.toISOString(),
      seatCount: booking.seats.length,
      paymentStatus: booking.payments[0]?.status ?? null,
      customerName: booking.user.name,
      event: {
        id: booking.event.id,
        title: booking.event.title,
      },
    })),
  };

  return { dashboard };
}

type SectionSoldRow = { sectionId: string; sold: number };

export async function getOrganizerEventAnalytics(
  organizerId: string,
  eventId: string,
): Promise<OrganizerEventAnalyticsResponse> {
  const event = await prisma.event.findFirst({
    where: { id: eventId, organizerId },
    include: organizerEventInclude,
  });

  if (!event) throw notFound('Event not found');

  const [bookingGroups, seatsSold, ticketGroups, revenue, sectionSales, bookings, attendees] =
    await Promise.all([
      prisma.booking.groupBy({
        by: ['status'],
        where: { eventId },
        _count: { _all: true },
      }),
      prisma.bookingSeat.count({
        where: { status: 'CONFIRMED', booking: { eventId } },
      }),
      prisma.ticket.groupBy({
        by: ['status'],
        where: { eventId },
        _count: { _all: true },
      }),
      prisma.payment.aggregate({
        where: { status: 'CAPTURED', booking: { eventId } },
        _sum: { amountMinor: true },
      }),
      prisma.$queryRaw<SectionSoldRow[]>`
      SELECT s."sectionId" AS "sectionId", COUNT(a."id")::int AS "sold"
      FROM "SeatAllocation" a
      JOIN "Seat" s ON s."id" = a."seatId"
      WHERE s."eventId" = CAST(${eventId} AS uuid)
      GROUP BY s."sectionId"
    `,
      prisma.booking.findMany({
        where: { eventId },
        orderBy: { createdAt: 'desc' },
        take: 100,
        include: {
          user: { select: { id: true, name: true, email: true } },
          seats: { select: { id: true } },
          tickets: { select: { status: true } },
          payments: { take: 1, select: { status: true } },
        },
      }),
      prisma.ticket.findMany({
        where: { eventId },
        orderBy: { issuedAt: 'desc' },
        take: 500,
        include: {
          seat: {
            select: {
              rowLabel: true,
              seatNumber: true,
              section: { select: { name: true } },
            },
          },
          booking: {
            select: {
              reference: true,
              user: { select: { name: true, email: true } },
            },
          },
        },
      }),
    ]);

  const capacity = event.sections.reduce((total, section) => total + section._count.seats, 0);
  const bookingCount = (status: string) =>
    bookingGroups.find((group) => group.status === status)?._count._all ?? 0;
  const ticketCount = (status: string) =>
    ticketGroups.find((group) => group.status === status)?._count._all ?? 0;
  const soldBySection = new Map(sectionSales.map((row) => [row.sectionId, row.sold]));

  const sections: OrganizerSectionPerformance[] = event.sections.map((section) => {
    const sold = soldBySection.get(section.id) ?? 0;
    const seatCount = section._count.seats;

    return {
      id: section.id,
      name: section.name,
      priceMinor: section.priceMinor,
      currency: section.currency,
      seatCount,
      sold,
      available: Math.max(0, seatCount - sold),
      sellThroughPct: sellThrough(sold, seatCount),
    };
  });

  const summary: OrganizerEventAnalyticsResponse['analytics']['summary'] = {
    capacity,
    seatsSold,
    confirmedBookings: bookingCount('CONFIRMED'),
    pendingBookings: bookingCount('PENDING_PAYMENT'),
    reviewBookings: bookingCount('PAYMENT_REVIEW'),
    ticketsIssued: ticketCount('VALID') + ticketCount('REDEEMED'),
    ticketsRedeemed: ticketCount('REDEEMED'),
    ticketsValid: ticketCount('VALID'),
    revenueMinor: revenue._sum.amountMinor ?? 0,
    currency: event.currency,
    sellThroughPct: sellThrough(seatsSold, capacity),
  };

  const bookingRows: OrganizerBookingRow[] = bookings.map((booking) => ({
    id: booking.id,
    reference: booking.reference,
    status: booking.status,
    amountMinor: booking.amountMinor,
    currency: booking.currency,
    createdAt: booking.createdAt.toISOString(),
    confirmedAt: booking.confirmedAt?.toISOString() ?? null,
    seatCount: booking.seats.length,
    ticketCount: booking.tickets.length,
    ticketsRedeemed: booking.tickets.filter((ticket) => ticket.status === 'REDEEMED').length,
    paymentStatus: booking.payments[0]?.status ?? null,
    customer: booking.user,
  }));

  const attendeeRows: OrganizerAttendee[] = attendees.map((ticket) => ({
    ticketId: ticket.id,
    status: ticket.status,
    sectionName: ticket.seat.section.name,
    seatLabel: `${ticket.seat.rowLabel}-${ticket.seat.seatNumber}`,
    customerName: ticket.booking.user.name,
    customerEmail: ticket.booking.user.email,
    bookingReference: ticket.booking.reference,
    issuedAt: ticket.issuedAt.toISOString(),
    redeemedAt: ticket.redeemedAt?.toISOString() ?? null,
  }));

  return {
    analytics: {
      generatedAt: new Date().toISOString(),
      event: {
        id: event.id,
        title: event.title,
        status: event.status,
        startsAt: event.startsAt.toISOString(),
        endsAt: event.endsAt?.toISOString() ?? null,
        city: event.city,
        venueName: event.venueName,
        imageUrl: event.imageUrl,
        currency: event.currency,
      },
      summary,
      sections,
      bookings: bookingRows,
      attendees: attendeeRows,
    },
  };
}
