import { Prisma } from '@prisma/client';
import type {
  AdminBookingActionResponse,
  AdminBookingDetail,
  AdminBookingDetailResponse,
  AdminBookingListQuery,
  AdminBookingListResponse,
  AdminBookingPayment,
  AdminBookingSummary,
  AdminEventListQuery,
  AdminEventListResponse,
  AdminEventResponse,
  AdminEventSummary,
  AdminModerateEventInput,
  AdminOverview,
  AdminPaymentReviewActionResponse,
  AdminPaymentReviewDetail,
  AdminPaymentReviewDetailResponse,
  AdminPaymentReviewListQuery,
  AdminPaymentReviewListResponse,
  AdminPaymentReviewSummary,
  AdminRefundInitiationResponse,
  AdminRefundVerificationResponse,
  AdminReviewRecheckResponse,
  AdminUpdateRoleInput,
  AdminUserListQuery,
  AdminUserListResponse,
  AdminUserResponse,
  AdminUserSummary,
  BookingSeatSummary,
  TicketSummary,
} from '@eventsync/shared';
import { conflict, notFound } from '../../lib/errors';
import { logger } from '../../lib/logger';
import { prisma } from '../../lib/prisma';
import { toPublicUser } from '../auth/auth.service';
import { releaseSeatHold } from '../seats/seat-hold.service';
import {
  createProviderRefund,
  fetchProviderPayment,
  fetchProviderRefund,
  getPaymentMode,
  type ProviderPayment,
} from '../payments/payment.provider';
import {
  listAuditForEntities,
  listAuditForEntity,
  listRecentAudit,
  recordAudit,
  type RequestAuditMeta,
} from '../audit/audit.service';

const userInclude = {
  _count: {
    select: {
      events: true,
      bookings: true,
    },
  },
} satisfies Prisma.UserInclude;

type UserRow = Prisma.UserGetPayload<{ include: typeof userInclude }>;

function toAdminUser(user: UserRow): AdminUserSummary {
  return {
    ...toPublicUser(user),
    lastLoginAt: user.lastLoginAt?.toISOString() ?? null,
    counts: {
      eventsOwned: user._count.events,
      bookingsMade: user._count.bookings,
    },
  };
}

function searchUsersWhere(query: AdminUserListQuery): Prisma.UserWhereInput {
  return {
    ...(query.role ? { role: query.role } : {}),
    ...(query.q
      ? {
          OR: [
            { name: { contains: query.q, mode: 'insensitive' } },
            { email: { contains: query.q, mode: 'insensitive' } },
          ],
        }
      : {}),
  };
}

export async function listAdminUsers(query: AdminUserListQuery): Promise<AdminUserListResponse> {
  const where = searchUsersWhere(query);

  const [users, total] = await prisma.$transaction([
    prisma.user.findMany({
      where,
      include: userInclude,
      orderBy: { createdAt: 'desc' },
      skip: query.offset,
      take: query.limit,
    }),
    prisma.user.count({ where }),
  ]);

  return { users: users.map(toAdminUser), total };
}

export async function updateUserRole(
  actorId: string,
  targetId: string,
  input: AdminUpdateRoleInput,
  meta: RequestAuditMeta,
): Promise<AdminUserResponse> {
  return prisma.$transaction(async (tx) => {
    const target = await tx.user.findUnique({ where: { id: targetId } });

    if (!target) throw notFound('User not found');

    if (target.id === actorId && input.role !== 'ADMIN') {
      throw conflict('You cannot remove your own admin access.', 'SELF_DEMOTION_BLOCKED');
    }

    if (target.role === input.role) {
      const unchanged = await tx.user.findUniqueOrThrow({
        where: { id: target.id },
        include: userInclude,
      });
      return {
        user: toAdminUser(unchanged),
        message: 'This user already has that role.',
      };
    }

    if (target.role === 'ADMIN' && input.role !== 'ADMIN') {
      const admins = await tx.user.count({ where: { role: 'ADMIN' } });

      if (admins <= 1) {
        throw conflict('The last admin account cannot be demoted.', 'LAST_ADMIN');
      }
    }

    const updated = await tx.user.update({
      where: { id: target.id },
      data: { role: input.role },
      include: userInclude,
    });

    // A role change must not leave a refresh session with the old privilege.
    await tx.refreshToken.updateMany({
      where: { userId: target.id, revokedAt: null },
      data: { revokedAt: new Date() },
    });

    await recordAudit(tx, {
      actorId,
      action: 'USER_ROLE_CHANGED',
      entityType: 'USER',
      entityId: target.id,
      metadata: {
        previousRole: target.role,
        nextRole: input.role,
        note: input.note ?? null,
      },
      ip: meta.ip,
      userAgent: meta.userAgent,
    });

    return {
      user: toAdminUser(updated),
      message: `${updated.name}'s role changed to ${input.role}. Their refresh sessions were revoked.`,
    };
  });
}

type EventAggRow = {
  eventId: string;
  confirmedBookings: number;
  seatsSold: number;
  revenueMinor: number;
  ticketsRedeemed: number;
};

async function eventAggregates(eventIds: string[]): Promise<Map<string, EventAggRow>> {
  if (eventIds.length === 0) return new Map();

  const rows = await prisma.$queryRaw<EventAggRow[]>`
    SELECT
      e."id" AS "eventId",
      (SELECT COUNT(*)::int FROM "Booking" b WHERE b."eventId" = e."id" AND b."status" = 'CONFIRMED') AS "confirmedBookings",
      (SELECT COUNT(*)::int FROM "BookingSeat" bs JOIN "Booking" b ON b."id" = bs."bookingId" WHERE b."eventId" = e."id" AND bs."status" = 'CONFIRMED') AS "seatsSold",
      (SELECT COALESCE(SUM(p."amountMinor"), 0)::int FROM "Payment" p JOIN "Booking" b ON b."id" = p."bookingId" WHERE b."eventId" = e."id" AND p."status" = 'CAPTURED') AS "revenueMinor",
      (SELECT COUNT(*)::int FROM "Ticket" t WHERE t."eventId" = e."id" AND t."status" = 'REDEEMED') AS "ticketsRedeemed"
    FROM "Event" e
    WHERE e."id" = ANY(${eventIds}::uuid[])
  `;

  return new Map(rows.map((row) => [row.eventId, row]));
}

const adminEventInclude = {
  organizer: { select: { id: true, name: true, email: true } },
  sections: { select: { _count: { select: { seats: true } } } },
} satisfies Prisma.EventInclude;

type AdminEventRow = Prisma.EventGetPayload<{ include: typeof adminEventInclude }>;

function toAdminEvent(row: AdminEventRow, stats: EventAggRow | undefined): AdminEventSummary {
  return {
    id: row.id,
    title: row.title,
    status: row.status,
    category: row.category as AdminEventSummary['category'],
    venueName: row.venueName,
    city: row.city,
    imageUrl: row.imageUrl,
    startsAt: row.startsAt.toISOString(),
    publishedAt: row.publishedAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
    organizer: row.organizer,
    sectionCount: row.sections.length,
    seatCount: row.sections.reduce((total, section) => total + section._count.seats, 0),
    confirmedBookings: stats?.confirmedBookings ?? 0,
    seatsSold: stats?.seatsSold ?? 0,
    ticketsRedeemed: stats?.ticketsRedeemed ?? 0,
    revenueMinor: stats?.revenueMinor ?? 0,
    currency: row.currency,
  };
}

export async function listAdminEvents(query: AdminEventListQuery): Promise<AdminEventListResponse> {
  const where: Prisma.EventWhereInput = {
    ...(query.status ? { status: query.status } : {}),
    ...(query.q
      ? {
          OR: [
            { title: { contains: query.q, mode: 'insensitive' } },
            { venueName: { contains: query.q, mode: 'insensitive' } },
            { city: { contains: query.q, mode: 'insensitive' } },
            { organizer: { name: { contains: query.q, mode: 'insensitive' } } },
            { organizer: { email: { contains: query.q, mode: 'insensitive' } } },
          ],
        }
      : {}),
  };

  const [events, total] = await prisma.$transaction([
    prisma.event.findMany({
      where,
      include: adminEventInclude,
      orderBy: { startsAt: 'asc' },
      skip: query.offset,
      take: query.limit,
    }),
    prisma.event.count({ where }),
  ]);

  const stats = await eventAggregates(events.map((event) => event.id));

  return { events: events.map((event) => toAdminEvent(event, stats.get(event.id))), total };
}

export async function moderateEvent(
  actorId: string,
  eventId: string,
  input: AdminModerateEventInput,
  meta: RequestAuditMeta,
): Promise<AdminEventResponse> {
  const result = await prisma.$transaction(async (tx) => {
    const locked = await tx.$queryRaw<Array<{ id: string }>>`
      SELECT "id" FROM "Event" WHERE "id" = CAST(${eventId} AS uuid) FOR UPDATE
    `;

    if (locked.length === 0) throw notFound('Event not found');

    const event = await tx.event.findUniqueOrThrow({
      where: { id: eventId },
      include: adminEventInclude,
    });

    let nextStatus: AdminEventSummary['status'];

    if (input.action === 'unpublish') {
      if (event.status !== 'PUBLISHED') {
        throw conflict('Only a published event can be unpublished.', 'INVALID_EVENT_STATE');
      }
      nextStatus = 'UNPUBLISHED';
    } else if (input.action === 'restore') {
      if (event.status !== 'UNPUBLISHED') {
        throw conflict('Only an unpublished event can be restored.', 'INVALID_EVENT_STATE');
      }

      const seatCount = event.sections.reduce(
        (total, section) => total + section._count.seats,
        0,
      );

      if (event.startsAt <= new Date()) {
        throw conflict('This event has already started and cannot be republished.', 'EVENT_STARTED');
      }

      if (seatCount === 0) {
        throw conflict('This event has no seats, so it cannot be republished.', 'EVENT_WITHOUT_SEATS');
      }

      nextStatus = 'PUBLISHED';
    } else {
      if (event.status === 'ARCHIVED') {
        throw conflict('This event is already archived.', 'INVALID_EVENT_STATE');
      }
      nextStatus = 'ARCHIVED';
    }

    const updated = await tx.event.update({
      where: { id: event.id },
      data: {
        status: nextStatus,
        ...(nextStatus === 'PUBLISHED' && !event.publishedAt
          ? { publishedAt: new Date() }
          : {}),
      },
      include: adminEventInclude,
    });

    await recordAudit(tx, {
      actorId,
      action: 'EVENT_MODERATED',
      entityType: 'EVENT',
      entityId: event.id,
      metadata: {
        moderationAction: input.action,
        previousStatus: event.status,
        nextStatus,
        note: input.note ?? null,
      },
      ip: meta.ip,
      userAgent: meta.userAgent,
    });

    return updated;
  });

  const stats = await eventAggregates([result.id]);

  return {
    event: toAdminEvent(result, stats.get(result.id)),
    message:
      input.action === 'unpublish'
        ? 'Event unpublished and removed from public sale.'
        : input.action === 'restore'
          ? 'Event restored to public sale.'
          : 'Event archived. Existing tickets remain valid for door verification.',
  };
}

const adminBookingInclude = {
  user: { select: { id: true, name: true, email: true } },
  event: {
    select: {
      id: true,
      title: true,
      status: true,
      startsAt: true,
      city: true,
      organizerId: true,
      organizer: { select: { name: true } },
    },
  },
  payments: { orderBy: { createdAt: 'desc' as const }, take: 1 },
  seats: {
    orderBy: { priceMinor: 'asc' as const },
    include: {
      seat: {
        select: {
          id: true,
          rowLabel: true,
          seatNumber: true,
          priceMinor: true,
          currency: true,
          section: { select: { name: true } },
        },
      },
    },
  },
  tickets: {
    orderBy: { issuedAt: 'asc' as const },
    include: {
      seat: {
        select: {
          id: true,
          rowLabel: true,
          seatNumber: true,
          priceMinor: true,
          currency: true,
          section: { select: { name: true } },
        },
      },
    },
  },
} satisfies Prisma.BookingInclude;

type AdminBookingRow = Prisma.BookingGetPayload<{ include: typeof adminBookingInclude }>;
type AdminBookingWithPayment = AdminBookingRow & {
  payments: Array<
    Prisma.PaymentGetPayload<{
      include: { reviewResolvedBy: { select: { id: true; name: true } } };
    }>
  >;
};

function seatSummary(seat: {
  id: string;
  rowLabel: string;
  seatNumber: number;
  priceMinor: number;
  currency: string;
  section: { name: string };
}): BookingSeatSummary {
  return {
    id: seat.id,
    rowLabel: seat.rowLabel,
    seatNumber: seat.seatNumber,
    sectionName: seat.section.name,
    priceMinor: seat.priceMinor,
    currency: seat.currency,
  };
}

function toAdminPayment(payment: AdminBookingWithPayment['payments'][number]): AdminBookingPayment {
  return {
    id: payment.id,
    status: payment.status,
    provider: payment.provider,
    providerOrderId: payment.providerOrderId,
    providerPaymentId: payment.providerPaymentId,
    amountMinor: payment.amountMinor,
    currency: payment.currency,
    method: payment.method,
    verifiedAt: payment.verifiedAt?.toISOString() ?? null,
    refundProviderId: payment.refundProviderId,
    refundAmountMinor: payment.refundAmountMinor,
    refundedAt: payment.refundedAt?.toISOString() ?? null,
    reviewResolvedAt: payment.reviewResolvedAt?.toISOString() ?? null,
    reviewResolvedBy: payment.reviewResolvedBy,
  };
}

function toAdminBooking(row: AdminBookingWithPayment): AdminBookingSummary {
  return {
    id: row.id,
    reference: row.reference,
    status: row.status,
    amountMinor: row.amountMinor,
    currency: row.currency,
    createdAt: row.createdAt.toISOString(),
    expiresAt: row.expiresAt.toISOString(),
    confirmedAt: row.confirmedAt?.toISOString() ?? null,
    seatCount: row.seats.length,
    ticketCount: row.tickets.length,
    ticketsRedeemed: row.tickets.filter((ticket) => ticket.status === 'REDEEMED').length,
    customer: row.user,
    event: {
      id: row.event.id,
      title: row.event.title,
      status: row.event.status,
      startsAt: row.event.startsAt.toISOString(),
      city: row.event.city,
      organizerId: row.event.organizerId,
      organizerName: row.event.organizer.name,
    },
    payment: row.payments[0] ? toAdminPayment(row.payments[0]) : null,
  };
}

function toTicketSummary(ticket: AdminBookingWithPayment['tickets'][number]): TicketSummary {
  return {
    id: ticket.id,
    status: ticket.status,
    qrVersion: ticket.qrVersion,
    issuedAt: ticket.issuedAt.toISOString(),
    redeemedAt: ticket.redeemedAt?.toISOString() ?? null,
    seat: seatSummary(ticket.seat),
  };
}

function bookingSearchWhere(query: AdminBookingListQuery): Prisma.BookingWhereInput {
  return {
    ...(query.status ? { status: query.status } : {}),
    ...(query.paymentStatus
      ? { payments: { some: { status: query.paymentStatus } } }
      : {}),
    ...(query.q
      ? {
          OR: [
            { reference: { contains: query.q, mode: 'insensitive' } },
            { user: { name: { contains: query.q, mode: 'insensitive' } } },
            { user: { email: { contains: query.q, mode: 'insensitive' } } },
            { event: { title: { contains: query.q, mode: 'insensitive' } } },
          ],
        }
      : {}),
  };
}

function adminBookingFindManyArgs(
  where: Prisma.BookingWhereInput,
  skip: number,
  take: number,
): Prisma.BookingFindManyArgs {
  return {
    where,
    include: {
      ...adminBookingInclude,
      payments: {
        orderBy: { createdAt: 'desc' },
        take: 1,
        include: { reviewResolvedBy: { select: { id: true, name: true } } },
      },
    },
    orderBy: { createdAt: 'desc' },
    skip,
    take,
  };
}

export async function listAdminBookings(
  query: AdminBookingListQuery,
): Promise<AdminBookingListResponse> {
  const where = bookingSearchWhere(query);

  const [bookings, total] = await prisma.$transaction([
    prisma.booking.findMany(
      adminBookingFindManyArgs(where, query.offset, query.limit) as Prisma.BookingFindManyArgs,
    ),
    prisma.booking.count({ where }),
  ]);

  return {
    bookings: (bookings as AdminBookingWithPayment[]).map(toAdminBooking),
    total,
  };
}

export async function getAdminBooking(bookingId: string): Promise<AdminBookingDetailResponse> {
  const booking = (await prisma.booking.findUnique({
    where: { id: bookingId },
    include: {
      ...adminBookingInclude,
      payments: {
        orderBy: { createdAt: 'desc' },
        take: 1,
        include: { reviewResolvedBy: { select: { id: true, name: true } } },
      },
    },
  })) as AdminBookingWithPayment | null;

  if (!booking) throw notFound('Booking not found');

  const payment = booking.payments[0];
  const audit = await listAuditForEntities(
    [
      { entityType: 'BOOKING', entityId: booking.id },
      ...(payment ? [{ entityType: 'PAYMENT', entityId: payment.id }] : []),
    ],
    50,
  );

  const detail: AdminBookingDetail = {
    ...toAdminBooking(booking),
    seats: booking.seats.map((seat) => seatSummary(seat.seat)),
    tickets: booking.tickets.map(toTicketSummary),
    audit,
  };

  return { booking: detail };
}

export async function cancelPendingBooking(
  actorId: string,
  bookingId: string,
  reason: string,
  meta: RequestAuditMeta,
): Promise<AdminBookingActionResponse> {
  const release = await prisma.$transaction(async (tx) => {
    const locked = await tx.$queryRaw<Array<{ id: string }>>`
      SELECT "id" FROM "Booking" WHERE "id" = CAST(${bookingId} AS uuid) FOR UPDATE
    `;

    if (locked.length === 0) throw notFound('Booking not found');

    const booking = await tx.booking.findUniqueOrThrow({
      where: { id: bookingId },
      include: {
        payments: { select: { status: true } },
        seats: { select: { seatId: true } },
      },
    });

    if (booking.status !== 'PENDING_PAYMENT') {
      throw conflict('Only a pending-payment booking can be cancelled here.', 'INVALID_BOOKING_STATE');
    }

    const paymentStatus = booking.payments[0]?.status ?? null;

    if (
      paymentStatus === 'AUTHORIZED' ||
      paymentStatus === 'CAPTURED' ||
      paymentStatus === 'REFUND_REQUIRED' ||
      paymentStatus === 'REFUNDED'
    ) {
      throw conflict(
        'This booking has provider money attached. Use the payment-review workflow instead.',
        'PAYMENT_ATTACHED',
      );
    }

    await tx.booking.update({
      where: { id: booking.id },
      data: { status: 'CANCELLED' },
    });
    await tx.bookingSeat.updateMany({
      where: { bookingId: booking.id, status: 'PENDING' },
      data: { status: 'RELEASED' },
    });

    await recordAudit(tx, {
      actorId,
      action: 'BOOKING_CANCELLED',
      entityType: 'BOOKING',
      entityId: booking.id,
      metadata: {
        reason,
        previousStatus: booking.status,
        paymentStatus,
        seatCount: booking.seats.length,
      },
      ip: meta.ip,
      userAgent: meta.userAgent,
    });

    return {
      userId: booking.userId,
      holdId: booking.holdId,
    };
  });

  try {
    await releaseSeatHold(release.userId, release.holdId);
  } catch (error) {
    logger.warn(
      { error, bookingId, holdId: release.holdId },
      'Booking cancelled but its Redis hold could not be released',
    );
  }

  const detail = await getAdminBooking(bookingId);

  return {
    booking: detail.booking,
    message: 'Pending booking cancelled. No captured money was attached to it.',
  };
}

const paymentReviewInclude = {
  booking: {
    include: {
      user: { select: { id: true, name: true, email: true } },
      event: {
        select: {
          id: true,
          title: true,
          status: true,
          startsAt: true,
          organizer: { select: { name: true } },
        },
      },
      seats: {
        orderBy: { priceMinor: 'asc' as const },
        include: {
          seat: {
            select: {
              id: true,
              rowLabel: true,
              seatNumber: true,
              priceMinor: true,
              currency: true,
              section: { select: { name: true } },
            },
          },
        },
      },
      tickets: {
        orderBy: { issuedAt: 'asc' as const },
        include: {
          seat: {
            select: {
              id: true,
              rowLabel: true,
              seatNumber: true,
              priceMinor: true,
              currency: true,
              section: { select: { name: true } },
            },
          },
        },
      },
    },
  },
  reviewResolvedBy: { select: { id: true, name: true } },
} satisfies Prisma.PaymentInclude;

type PaymentReviewRow = Prisma.PaymentGetPayload<{ include: typeof paymentReviewInclude }>;

function toPaymentReviewSummary(row: PaymentReviewRow): AdminPaymentReviewSummary {
  return {
    payment: toAdminPayment(row),
    booking: {
      id: row.booking.id,
      reference: row.booking.reference,
      status: row.booking.status,
      amountMinor: row.booking.amountMinor,
      currency: row.booking.currency,
      createdAt: row.booking.createdAt.toISOString(),
      expiresAt: row.booking.expiresAt.toISOString(),
      seatCount: row.booking.seats.length,
    },
    customer: row.booking.user,
    event: {
      id: row.booking.event.id,
      title: row.booking.event.title,
      status: row.booking.event.status,
      startsAt: row.booking.event.startsAt.toISOString(),
      organizerName: row.booking.event.organizer.name,
    },
  };
}

async function toPaymentReviewDetail(row: PaymentReviewRow): Promise<AdminPaymentReviewDetail> {
  const audit = await listAuditForEntities(
    [
      { entityType: 'PAYMENT', entityId: row.id },
      { entityType: 'BOOKING', entityId: row.booking.id },
    ],
    60,
  );

  return {
    ...toPaymentReviewSummary(row),
    seats: row.booking.seats.map((seat) => seatSummary(seat.seat)),
    tickets: row.booking.tickets.map(toTicketSummary),
    audit,
  };
}

function reviewWhere(query: AdminPaymentReviewListQuery): Prisma.PaymentWhereInput {
  if (query.state === 'OPEN') {
    return { status: 'REFUND_REQUIRED', reviewResolvedAt: null };
  }

  if (query.state === 'RESOLVED') {
    return { reviewResolvedAt: { not: null } };
  }

  return {};
}

export async function listPaymentReviews(
  query: AdminPaymentReviewListQuery,
): Promise<AdminPaymentReviewListResponse> {
  const where = reviewWhere(query);

  const [rows, total] = await prisma.$transaction([
    prisma.payment.findMany({
      where,
      include: paymentReviewInclude,
      orderBy: { createdAt: 'desc' },
      skip: query.offset,
      take: query.limit,
    }),
    prisma.payment.count({ where }),
  ]);

  return { reviews: rows.map(toPaymentReviewSummary), total };
}

async function findPaymentReview(paymentId: string): Promise<PaymentReviewRow> {
  const row = await prisma.payment.findUnique({
    where: { id: paymentId },
    include: paymentReviewInclude,
  });

  if (!row) throw notFound('Payment review not found');
  return row;
}

export async function getPaymentReview(
  paymentId: string,
): Promise<AdminPaymentReviewDetailResponse> {
  const row = await findPaymentReview(paymentId);
  return { review: await toPaymentReviewDetail(row) };
}

function requireOpenReview(row: PaymentReviewRow): void {
  if (row.reviewResolvedAt) {
    throw conflict('This payment review is already resolved.', 'REVIEW_ALREADY_RESOLVED');
  }

  if (row.status !== 'REFUND_REQUIRED' || row.booking.status !== 'PAYMENT_REVIEW') {
    throw conflict('This payment is not awaiting review.', 'REVIEW_NOT_OPEN');
  }
}

async function detailResponse(
  paymentId: string,
  message: string,
): Promise<AdminPaymentReviewActionResponse> {
  const row = await findPaymentReview(paymentId);
  return { review: await toPaymentReviewDetail(row), message };
}

export async function recheckPaymentReview(
  actorId: string,
  paymentId: string,
  meta: RequestAuditMeta,
): Promise<AdminReviewRecheckResponse> {
  const row = await findPaymentReview(paymentId);
  requireOpenReview(row);

  if (!row.providerPaymentId) {
    throw conflict(
      'No provider payment ID is recorded for this review. Reconcile it in the provider dashboard first.',
      'PROVIDER_PAYMENT_MISSING',
    );
  }

  const providerPayment: ProviderPayment = await fetchProviderPayment(row.providerPaymentId);

  if (providerPayment.orderId !== row.providerOrderId) {
    throw conflict('The provider payment belongs to a different order.', 'PROVIDER_MISMATCH');
  }

  if (providerPayment.status === 'failed') {
    await prisma.$transaction(async (tx) => {
      const locked = await tx.$queryRaw<Array<{ id: string }>>`
        SELECT "id" FROM "Booking" WHERE "id" = CAST(${row.booking.id} AS uuid) FOR UPDATE
      `;

      if (locked.length === 0) throw notFound('Booking not found');

      await tx.payment.update({
        where: { id: row.id },
        data: {
          status: 'FAILED',
          reviewResolvedAt: new Date(),
          reviewResolvedById: actorId,
        },
      });
      await tx.booking.update({
        where: { id: row.booking.id },
        data: { status: 'CANCELLED' },
      });

      await recordAudit(tx, {
        actorId,
        action: 'PAYMENT_REVIEW_CLOSED_NOT_CAPTURED',
        entityType: 'PAYMENT',
        entityId: row.id,
        metadata: {
          providerStatus: providerPayment.status,
          providerPaymentId: row.providerPaymentId,
          bookingId: row.booking.id,
        },
        ip: meta.ip,
        userAgent: meta.userAgent,
      });
    });

    return {
      ...(await detailResponse(
        paymentId,
        'Provider confirms this payment was not captured. Review closed without a refund.',
      )),
      providerPaymentStatus: providerPayment.status,
    };
  }

  await recordAudit(prisma, {
    actorId,
    action: 'PAYMENT_REVIEW_RECHECKED',
    entityType: 'PAYMENT',
    entityId: row.id,
    metadata: {
      providerStatus: providerPayment.status,
      providerPaymentId: row.providerPaymentId,
      providerAmountMinor: providerPayment.amountMinor,
      providerCurrency: providerPayment.currency,
    },
    ip: meta.ip,
    userAgent: meta.userAgent,
  });

  return {
    ...(await detailResponse(
      paymentId,
      providerPayment.status === 'captured'
        ? 'Provider confirms the payment is captured. A refund is still required.'
        : `Provider reports "${providerPayment.status}". The review stays open: only a captured or failed payment can be resolved safely.`,
    )),
    providerPaymentStatus: providerPayment.status,
  };
}

export async function initiateRefund(
  actorId: string,
  paymentId: string,
  meta: RequestAuditMeta,
): Promise<AdminRefundInitiationResponse> {
  const row = await findPaymentReview(paymentId);
  requireOpenReview(row);

  if (!row.providerPaymentId) {
    throw conflict(
      'No provider payment ID is recorded, so a refund cannot be initiated safely.',
      'PROVIDER_PAYMENT_MISSING',
    );
  }

  if (row.refundProviderId) {
    const existing = await fetchProviderRefund(row.refundProviderId);

    return {
      refund: {
        id: existing.id,
        status: existing.status,
        amountMinor: existing.amountMinor,
        currency: existing.currency,
      },
      message: 'A provider refund already exists for this payment. Verify it before closing the review.',
    };
  }

  const providerPayment = await fetchProviderPayment(row.providerPaymentId);

  if (providerPayment.orderId !== row.providerOrderId) {
    throw conflict('The provider payment belongs to a different order.', 'PROVIDER_MISMATCH');
  }

  if (providerPayment.status !== 'captured') {
    throw conflict(
      `Provider reports "${providerPayment.status}". Run a recheck before refunding.`,
      'PAYMENT_NOT_CAPTURED',
    );
  }

  const refund = await createProviderRefund({
    paymentId: row.providerPaymentId,
    amountMinor: providerPayment.amountMinor,
    currency: providerPayment.currency,
    notes: {
      bookingReference: row.booking.reference,
      reason: 'Captured payment could not be confirmed safely',
      environment: getPaymentMode() === 'mock' ? 'mock-test' : 'razorpay-test',
    },
  });

  await prisma.$transaction(async (tx) => {
    await tx.payment.update({
      where: { id: row.id },
      data: {
        refundProviderId: refund.id,
        refundAmountMinor: refund.amountMinor,
      },
    });

    await recordAudit(tx, {
      actorId,
      action: 'PAYMENT_REFUND_INITIATED',
      entityType: 'PAYMENT',
      entityId: row.id,
      metadata: {
        refundProviderId: refund.id,
        refundStatus: refund.status,
        refundAmountMinor: refund.amountMinor,
        refundCurrency: refund.currency,
        provider: getPaymentMode(),
      },
      ip: meta.ip,
      userAgent: meta.userAgent,
    });
  });

  return {
    refund: {
      id: refund.id,
      status: refund.status,
      amountMinor: refund.amountMinor,
      currency: refund.currency,
    },
    message:
      refund.status === 'processed'
        ? 'Provider refund is processed. Verify it to close the review and cancel the booking.'
        : 'Refund created at the provider. Wait for it to be processed, then verify.',
  };
}

export async function verifyRefund(
  actorId: string,
  paymentId: string,
  meta: RequestAuditMeta,
): Promise<AdminRefundVerificationResponse> {
  const row = await findPaymentReview(paymentId);

  if (row.status === 'REFUNDED' && row.reviewResolvedAt) {
    return {
      ...(await detailResponse(paymentId, 'This refund was already verified.')),
      refundVerified: true,
    };
  }

  requireOpenReview(row);

  if (!row.refundProviderId || row.refundAmountMinor === null) {
    throw conflict('Create a provider refund before verifying it.', 'REFUND_NOT_STARTED');
  }

  const refund = await fetchProviderRefund(row.refundProviderId);

  if (refund.paymentId !== row.providerPaymentId) {
    throw conflict('The refund belongs to a different provider payment.', 'REFUND_MISMATCH');
  }

  if (
    refund.amountMinor !== row.refundAmountMinor ||
    refund.currency !== row.currency
  ) {
    throw conflict('The refund amount or currency does not match this payment.', 'REFUND_MISMATCH');
  }

  if (refund.status !== 'processed') {
    throw conflict(
      `Provider refund status is "${refund.status}". Only a processed refund can close the review.`,
      'REFUND_NOT_PROCESSED',
    );
  }

  await prisma.$transaction(async (tx) => {
    const locked = await tx.$queryRaw<Array<{ id: string }>>`
      SELECT "id" FROM "Booking" WHERE "id" = CAST(${row.booking.id} AS uuid) FOR UPDATE
    `;

    if (locked.length === 0) throw notFound('Booking not found');

    const fresh = await tx.payment.findUniqueOrThrow({ where: { id: row.id } });

    if (fresh.status === 'REFUNDED' && fresh.reviewResolvedAt) return;

    if (fresh.status !== 'REFUND_REQUIRED' || fresh.reviewResolvedAt) {
      throw conflict('This review changed while the refund was being verified.', 'REVIEW_CHANGED');
    }

    await tx.payment.update({
      where: { id: fresh.id },
      data: {
        status: 'REFUNDED',
        refundedAt: new Date(),
        reviewResolvedAt: new Date(),
        reviewResolvedById: actorId,
      },
    });
    await tx.booking.update({
      where: { id: row.booking.id },
      data: { status: 'CANCELLED' },
    });
    await tx.bookingSeat.updateMany({
      where: { bookingId: row.booking.id, status: 'PENDING' },
      data: { status: 'RELEASED' },
    });

    await recordAudit(tx, {
      actorId,
      action: 'PAYMENT_REFUND_VERIFIED',
      entityType: 'PAYMENT',
      entityId: row.id,
      metadata: {
        refundProviderId: refund.id,
        refundStatus: refund.status,
        refundAmountMinor: refund.amountMinor,
        refundCurrency: refund.currency,
        providerPaymentId: row.providerPaymentId,
        bookingId: row.booking.id,
        provider: getPaymentMode(),
      },
      ip: meta.ip,
      userAgent: meta.userAgent,
    });
  });

  return {
    ...(await detailResponse(
      paymentId,
      'Provider confirmed the refund. Review closed and the booking was cancelled.',
    )),
    refundVerified: true,
  };
}

export async function getAdminOverview(): Promise<AdminOverview> {
  const [
    userGroups,
    eventGroups,
    bookingGroups,
    paymentGroups,
    ticketGroups,
    upcomingEvents,
    openReviews,
    recentAudit,
  ] = await Promise.all([
    prisma.user.groupBy({ by: ['role'], _count: { _all: true } }),
    prisma.event.groupBy({ by: ['status'], _count: { _all: true } }),
    prisma.booking.groupBy({ by: ['status'], _count: { _all: true } }),
    prisma.payment.groupBy({
      by: ['status'],
      _count: { _all: true },
      _sum: { amountMinor: true },
    }),
    prisma.ticket.groupBy({ by: ['status'], _count: { _all: true } }),
    prisma.event.count({ where: { status: 'PUBLISHED', startsAt: { gt: new Date() } } }),
    prisma.payment.count({ where: { status: 'REFUND_REQUIRED', reviewResolvedAt: null } }),
    listRecentAudit(8),
  ]);

  const userCount = (role: 'CUSTOMER' | 'ORGANIZER' | 'ADMIN') =>
    userGroups.find((group) => group.role === role)?._count._all ?? 0;
  const eventCount = (status: 'DRAFT' | 'PUBLISHED' | 'UNPUBLISHED' | 'ARCHIVED') =>
    eventGroups.find((group) => group.status === status)?._count._all ?? 0;
  const bookingCount = (
    status: 'PENDING_PAYMENT' | 'CONFIRMED' | 'EXPIRED' | 'CANCELLED' | 'PAYMENT_REVIEW',
  ) => bookingGroups.find((group) => group.status === status)?._count._all ?? 0;
  const paymentGroup = (status: string) => paymentGroups.find((group) => group.status === status);
  const ticketCount = (status: 'VALID' | 'REDEEMED' | 'VOID') =>
    ticketGroups.find((group) => group.status === status)?._count._all ?? 0;

  return {
    generatedAt: new Date().toISOString(),
    currency: 'INR',
    users: {
      total: userGroups.reduce((total, group) => total + group._count._all, 0),
      customers: userCount('CUSTOMER'),
      organizers: userCount('ORGANIZER'),
      admins: userCount('ADMIN'),
    },
    events: {
      total: eventGroups.reduce((total, group) => total + group._count._all, 0),
      draft: eventCount('DRAFT'),
      published: eventCount('PUBLISHED'),
      unpublished: eventCount('UNPUBLISHED'),
      archived: eventCount('ARCHIVED'),
      upcoming: upcomingEvents,
    },
    bookings: {
      total: bookingGroups.reduce((total, group) => total + group._count._all, 0),
      pendingPayment: bookingCount('PENDING_PAYMENT'),
      confirmed: bookingCount('CONFIRMED'),
      expired: bookingCount('EXPIRED'),
      cancelled: bookingCount('CANCELLED'),
      paymentReview: bookingCount('PAYMENT_REVIEW'),
    },
    payments: {
      capturedMinor: paymentGroup('CAPTURED')?._sum.amountMinor ?? 0,
      refundRequiredMinor: paymentGroup('REFUND_REQUIRED')?._sum.amountMinor ?? 0,
      refundedMinor: paymentGroup('REFUNDED')?._sum.amountMinor ?? 0,
      capturedCount: paymentGroup('CAPTURED')?._count._all ?? 0,
      refundRequiredCount: paymentGroup('REFUND_REQUIRED')?._count._all ?? 0,
      refundedCount: paymentGroup('REFUNDED')?._count._all ?? 0,
    },
    tickets: {
      issued: ticketGroups.reduce((total, group) => total + group._count._all, 0),
      valid: ticketCount('VALID'),
      redeemed: ticketCount('REDEEMED'),
      void: ticketCount('VOID'),
    },
    reviews: { open: openReviews },
    recentAudit,
  };
}

export async function getAdminAuditForBooking(bookingId: string) {
  return listAuditForEntity('BOOKING', bookingId);
}
