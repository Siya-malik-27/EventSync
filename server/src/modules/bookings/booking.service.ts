import { randomBytes, randomUUID } from 'node:crypto';
import { Prisma, type Booking, type Payment } from '@prisma/client';
import type {
  BookingCheckoutResponse,
  BookingDetail,
  BookingDetailResponse,
  BookingListResponse,
  BookingSeatSummary,
  BookingSummary,
  CheckoutSession,
  TicketSummary,
} from '@eventsync/shared';
import { conflict, notFound, serviceUnavailable, unprocessable } from '../../lib/errors';
import { logger } from '../../lib/logger';
import { prisma } from '../../lib/prisma';
import { extendSeatHoldForCheckout, getSeatHold } from '../seats/seat-hold.service';
import {
  createProviderOrder,
  getPaymentMode,
  getRazorpayKeyId,
  type ProviderOrder,
} from '../payments/payment.provider';

const bookingInclude = {
  user: { select: { name: true, email: true } },
  event: {
    select: {
      id: true,
      title: true,
      venueName: true,
      city: true,
      imageUrl: true,
      startsAt: true,
      timezone: true,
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
  payments: {
    orderBy: { createdAt: 'desc' as const },
    take: 1,
    select: { status: true, providerOrderId: true, amountMinor: true, currency: true },
  },
  _count: { select: { tickets: true } },
} satisfies Prisma.BookingInclude;

const bookingDetailInclude = {
  ...bookingInclude,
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

type BookingWithRelations = Prisma.BookingGetPayload<{ include: typeof bookingInclude }>;
type BookingDetailWithRelations = Prisma.BookingGetPayload<{ include: typeof bookingDetailInclude }>;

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

function serializeSummary(booking: BookingWithRelations): BookingSummary {
  return {
    id: booking.id,
    reference: booking.reference,
    status: booking.status,
    amountMinor: booking.amountMinor,
    currency: booking.currency,
    expiresAt: booking.expiresAt.toISOString(),
    createdAt: booking.createdAt.toISOString(),
    confirmedAt: booking.confirmedAt?.toISOString() ?? null,
    seatCount: booking.seats.length,
    ticketCount: booking._count.tickets,
    paymentStatus: booking.payments[0]?.status ?? null,
    event: {
      id: booking.event.id,
      title: booking.event.title,
      venueName: booking.event.venueName,
      city: booking.event.city,
      imageUrl: booking.event.imageUrl,
      startsAt: booking.event.startsAt.toISOString(),
      timezone: booking.event.timezone,
    },
    seats: booking.seats.map((row) => seatSummary(row.seat)),
  };
}

function serializeTicket(ticket: BookingDetailWithRelations['tickets'][number]): TicketSummary {
  return {
    id: ticket.id,
    status: ticket.status,
    qrVersion: ticket.qrVersion,
    issuedAt: ticket.issuedAt.toISOString(),
    redeemedAt: ticket.redeemedAt?.toISOString() ?? null,
    seat: seatSummary(ticket.seat),
  };
}

function serializeDetail(booking: BookingDetailWithRelations): BookingDetail {
  return {
    ...serializeSummary(booking),
    tickets: booking.tickets.map(serializeTicket),
  };
}

function checkoutSession(
  booking: Booking,
  payment: Pick<Payment, 'providerOrderId' | 'amountMinor' | 'currency'> | undefined,
  user: { name: string; email: string },
): CheckoutSession | null {
  if (!payment || booking.status !== 'PENDING_PAYMENT' || booking.expiresAt <= new Date()) {
    return null;
  }

  return {
    mode: getPaymentMode(),
    testMode: true,
    orderId: payment.providerOrderId,
    keyId: getRazorpayKeyId(),
    amountMinor: payment.amountMinor,
    currency: payment.currency,
    bookingReference: booking.reference,
    prefill: { name: user.name, email: user.email },
  };
}

function bookingReference(): string {
  const date = new Date();
  const stamp = [
    String(date.getUTCFullYear()).slice(2),
    String(date.getUTCMonth() + 1).padStart(2, '0'),
    String(date.getUTCDate()).padStart(2, '0'),
  ].join('');
  return `ES-${stamp}-${randomBytes(4).toString('hex').toUpperCase()}`;
}

async function findOwnedBooking(
  userId: string,
  bookingId: string,
): Promise<BookingDetailWithRelations> {
  const booking = await prisma.booking.findFirst({
    where: { id: bookingId, userId },
    include: bookingDetailInclude,
  });

  if (!booking) {
    throw notFound('Booking not found');
  }

  return booking;
}

/**
 * A provider order is created outside the booking transaction because it is an
 * external network call. Payment.bookingId is unique, so concurrent requests
 * cannot attach two orders to one booking.
 */
async function ensurePaymentOrder(bookingId: string): Promise<void> {
  const booking = await prisma.booking.findUnique({
    where: { id: bookingId },
    include: {
      payments: { take: 1, select: { id: true } },
      user: { select: { name: true, email: true } },
    },
  });

  if (!booking) throw notFound('Booking not found');
  if (booking.payments.length > 0) return;
  if (booking.status !== 'PENDING_PAYMENT' || booking.expiresAt <= new Date()) return;

  let order: ProviderOrder;

  try {
    order = await createProviderOrder({
      bookingId: booking.id,
      reference: booking.reference,
      amountMinor: booking.amountMinor,
      currency: booking.currency,
    });
  } catch (error) {
    logger.warn({ error, bookingId }, 'Could not create a payment provider order');
    throw serviceUnavailable('Checkout is temporarily unavailable. Your seats are still held.');
  }

  if (order.amountMinor !== booking.amountMinor || order.currency !== booking.currency) {
    logger.error(
      { bookingId, expected: booking.amountMinor, providerAmount: order.amountMinor },
      'Payment provider order did not match the booking total',
    );
    throw serviceUnavailable('Checkout is temporarily unavailable. Your seats are still held.');
  }

  try {
    await prisma.payment.create({
      data: {
        bookingId: booking.id,
        provider: getPaymentMode() === 'razorpay' ? 'razorpay' : 'mock',
        providerOrderId: order.id,
        amountMinor: order.amountMinor,
        currency: order.currency,
        status: 'CREATED',
      },
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      return;
    }
    throw error;
  }
}

async function findExistingForCheckout(
  userId: string,
  holdId: string,
  idempotencyKey?: string,
): Promise<Booking | null> {
  const [byHold, byKey] = await Promise.all([
    prisma.booking.findUnique({ where: { holdId } }),
    idempotencyKey
      ? prisma.booking.findFirst({ where: { userId, idempotencyKey } })
      : Promise.resolve(null),
  ]);

  if (byHold && byHold.userId !== userId) {
    throw notFound('Booking or hold not found');
  }

  if (byKey && byKey.userId !== userId) {
    throw notFound('Booking or hold not found');
  }

  if (byHold && byKey && byHold.id !== byKey.id) {
    throw conflict(
      'This idempotency key was already used for a different checkout.',
      'IDEMPOTENCY_KEY_REUSED',
    );
  }

  const existing = byHold ?? byKey;

  if (existing && existing.holdId !== holdId) {
    throw conflict(
      'This idempotency key was already used for a different checkout.',
      'IDEMPOTENCY_KEY_REUSED',
    );
  }

  return existing;
}

async function buildCheckoutResponse(
  bookingId: string,
  statusCodeIsNew: boolean,
): Promise<{ response: BookingCheckoutResponse; created: boolean }> {
  const booking = await prisma.booking.findUniqueOrThrow({
    where: { id: bookingId },
    include: bookingInclude,
  });
  const payment = booking.payments[0];

  return {
    response: {
      booking: serializeSummary(booking),
      checkout: checkoutSession(booking, payment, booking.user),
      serverTime: new Date().toISOString(),
    },
    created: statusCodeIsNew,
  };
}

export async function createBookingCheckout(
  userId: string,
  holdId: string,
  idempotencyKey?: string,
): Promise<{ response: BookingCheckoutResponse; created: boolean }> {
  const existing = await findExistingForCheckout(userId, holdId, idempotencyKey);

  if (existing) {
    if (existing.status === 'PENDING_PAYMENT') {
      await ensurePaymentOrder(existing.id);
    }
    return buildCheckoutResponse(existing.id, false);
  }

  const hold = await getSeatHold(userId, holdId);

  const event = await prisma.event.findFirst({
    where: { id: hold.eventId, status: 'PUBLISHED' },
    select: {
      id: true,
      startsAt: true,
      currency: true,
      maxSeatsPerOrder: true,
      seats: {
        where: { id: { in: hold.seatIds } },
        select: {
          id: true,
          priceMinor: true,
          currency: true,
        },
      },
    },
  });

  if (!event) {
    throw conflict('This event is no longer on sale.', 'EVENT_UNAVAILABLE');
  }

  if (event.startsAt <= new Date()) {
    throw conflict('This event has already started.', 'EVENT_UNAVAILABLE');
  }

  if (event.seats.length !== hold.seatIds.length) {
    throw conflict('The seats in this hold are no longer valid.', 'SEATS_UNAVAILABLE');
  }

  if (hold.seatCount > Math.min(6, event.maxSeatsPerOrder)) {
    throw conflict(
      `This event allows up to ${Math.min(6, event.maxSeatsPerOrder)} seats per booking.`,
      'SEAT_LIMIT_EXCEEDED',
    );
  }

  if (event.seats.some((seat) => seat.currency !== event.currency)) {
    logger.error({ eventId: event.id }, 'Seat currency does not match event currency');
    throw conflict('This event has an inventory configuration error.', 'INVENTORY_INVALID');
  }

  const allocated = await prisma.seatAllocation.findMany({
    where: { seatId: { in: hold.seatIds } },
    select: { seatId: true },
  });

  if (allocated.length > 0) {
    throw conflict('Some of these seats are already booked.', 'SEATS_UNAVAILABLE', {
      seatIds: allocated.map((row) => row.seatId),
    });
  }

  const amountMinor = event.seats.reduce((total, seat) => total + seat.priceMinor, 0);

  if (amountMinor <= 0) {
    throw unprocessable('This booking total is invalid.');
  }

  // Extend only after every local validation has passed. The Lua script checks
  // ownership and all seat tokens again atomically.
  const extension = await extendSeatHoldForCheckout(userId, holdId);

  let createdBooking: Booking;

  try {
    createdBooking = await prisma.$transaction(async (tx) => {
      return tx.booking.create({
        data: {
          reference: bookingReference(),
          userId,
          eventId: event.id,
          holdId,
          idempotencyKey: idempotencyKey ?? null,
          amountMinor,
          currency: event.currency,
          expiresAt: new Date(extension.expiresAt),
          seats: {
            create: event.seats.map((seat) => ({
              seatId: seat.id,
              priceMinor: seat.priceMinor,
            })),
          },
        },
      });
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      const raced = await findExistingForCheckout(userId, holdId, idempotencyKey);

      if (raced) {
        if (raced.status === 'PENDING_PAYMENT') await ensurePaymentOrder(raced.id);
        return buildCheckoutResponse(raced.id, false);
      }
    }

    throw error;
  }

  await ensurePaymentOrder(createdBooking.id);
  const built = await buildCheckoutResponse(createdBooking.id, true);
  return built;
}

export async function getBookingDetail(
  userId: string,
  bookingId: string,
): Promise<BookingDetailResponse> {
  const booking = await findOwnedBooking(userId, bookingId);

  return {
    booking: serializeDetail(booking),
    checkout: checkoutSession(booking, booking.payments[0], booking.user),
    serverTime: new Date().toISOString(),
  };
}

export async function listMyBookings(userId: string): Promise<BookingListResponse> {
  const bookings = await prisma.booking.findMany({
    where: { userId },
    orderBy: { createdAt: 'desc' },
    take: 50,
    include: bookingInclude,
  });

  return { bookings: bookings.map(serializeSummary) };
}

/** Exposed for tests and internal lookups that must never trust a client price. */
export function checkoutTotal(seats: Array<{ priceMinor: number }>): number {
  return seats.reduce((total, seat) => total + seat.priceMinor, 0);
}

/** Used only by the reconciliation service. */
export async function expireBookingRecord(bookingId: string): Promise<{
  expired: boolean;
  holdId: string;
  eventId: string;
  userId: string;
  seatIds: string[];
}> {
  return prisma.$transaction(async (tx) => {
    const booking = await tx.booking.findUnique({
      where: { id: bookingId },
      include: { seats: { select: { seatId: true } } },
    });

    if (
      !booking ||
      booking.status !== 'PENDING_PAYMENT' ||
      booking.expiresAt > new Date()
    ) {
      return { expired: false, holdId: '', eventId: '', userId: '', seatIds: [] };
    }

    const updated = await tx.booking.updateMany({
      where: { id: booking.id, status: 'PENDING_PAYMENT', expiresAt: { lte: new Date() } },
      data: { status: 'EXPIRED' },
    });

    if (updated.count === 0) {
      return { expired: false, holdId: '', eventId: '', userId: '', seatIds: [] };
    }

    await tx.bookingSeat.updateMany({
      where: { bookingId: booking.id, status: 'PENDING' },
      data: { status: 'RELEASED' },
    });

    return {
      expired: true,
      holdId: booking.holdId,
      eventId: booking.eventId,
      userId: booking.userId,
      seatIds: booking.seats.map((seat) => seat.seatId),
    };
  });
}

export function newIdempotencyKey(): string {
  return randomUUID();
}
