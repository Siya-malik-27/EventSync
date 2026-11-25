import { Prisma } from '@prisma/client';
import type {
  MockPaymentResult,
  PaymentVerifyResponse,
} from '@eventsync/shared';
import { conflict, notFound, serviceUnavailable, unprocessable } from '../../lib/errors';
import { logger } from '../../lib/logger';
import { prisma } from '../../lib/prisma';
import { emitSeatUpdate } from '../../realtime/socket';
import { bumpEventVersion, holdStillOwnsSeats, releaseSeatHold } from '../seats/seat-hold.service';
import { getBookingDetail } from '../bookings/booking.service';
import {
  createMockCapturedPayment,
  fetchProviderPayment,
  getPaymentMode,
  signProviderPayment,
  verifyProviderSignature,
} from './payment.provider';

export type VerifiedPayment = {
  orderId: string;
  paymentId: string;
  amountMinor: number;
  currency: string;
  method: string | null;
};

type ConfirmationOutcome = 'CONFIRMED' | 'ALREADY_CONFIRMED' | 'PAYMENT_REVIEW';

type ConfirmationResult = {
  outcome: ConfirmationOutcome;
  bookingId: string;
  userId: string;
  eventId: string;
  holdId: string;
  seatIds: string[];
};

type ReviewResult = ConfirmationResult | null;

function uniqueProviderPaymentConflict(paymentId: string, paymentRowId: string) {
  return prisma.payment.findFirst({
    where: { providerPaymentId: paymentId, NOT: { id: paymentRowId } },
    select: { id: true },
  });
}

async function afterCommit(result: ConfirmationResult, confirmed: boolean): Promise<void> {
  if (result.outcome === 'ALREADY_CONFIRMED') return;

  let version = 0;

  try {
    const release = await releaseSeatHold(result.userId, result.holdId);
    version = release?.version ?? 0;
  } catch (error) {
    logger.warn(
      { error, bookingId: result.bookingId, holdId: result.holdId },
      'Could not release a hold after payment processing',
    );
  }

  if (!confirmed) return;

  if (version === 0) {
    version = await bumpEventVersion(result.eventId);
  }

  emitSeatUpdate('seats:booked', {
    eventId: result.eventId,
    seatIds: result.seatIds,
    version,
  });
}

/**
 * Captured money that cannot be tied to a valid, still-held booking is put in
 * PAYMENT_REVIEW. It never creates an allocation or a ticket, so a late payment
 * cannot steal a seat from a later customer.
 */
export async function markPaymentReview(input: VerifiedPayment): Promise<ReviewResult> {
  const current = await prisma.payment.findUnique({
    where: { providerOrderId: input.orderId },
    select: { id: true },
  });

  if (!current) return null;

  const otherOwner = await uniqueProviderPaymentConflict(input.paymentId, current.id);

  let result: ReviewResult;

  try {
    result = await prisma.$transaction(async (tx) => {
      const locked = await tx.$queryRaw<Array<{ id: string }>>`
        SELECT "id" FROM "Booking" WHERE "id" = (
          SELECT "bookingId" FROM "Payment" WHERE "id" = CAST(${current.id} AS uuid)
        ) FOR UPDATE
      `;

      if (locked.length === 0) return null;

      const payment = await tx.payment.findUnique({
        where: { id: current.id },
        include: {
          booking: {
            include: {
              seats: { select: { seatId: true } },
            },
          },
        },
      });

      if (!payment) return null;

      const booking = payment.booking;

      if (booking.status === 'CONFIRMED') {
        return {
          outcome: 'ALREADY_CONFIRMED' as const,
          bookingId: booking.id,
          userId: booking.userId,
          eventId: booking.eventId,
          holdId: booking.holdId,
          seatIds: booking.seats.map((seat) => seat.seatId),
        };
      }

      await tx.booking.update({
        where: { id: booking.id },
        data: { status: 'PAYMENT_REVIEW' },
      });
      await tx.bookingSeat.updateMany({
        where: { bookingId: booking.id, status: 'PENDING' },
        data: { status: 'RELEASED' },
      });
      await tx.payment.update({
        where: { id: payment.id },
        data: {
          status: 'REFUND_REQUIRED',
          method: input.method,
          verifiedAt: new Date(),
          ...(otherOwner ? {} : { providerPaymentId: input.paymentId }),
        },
      });

      return {
        outcome: 'PAYMENT_REVIEW' as const,
        bookingId: booking.id,
        userId: booking.userId,
        eventId: booking.eventId,
        holdId: booking.holdId,
        seatIds: booking.seats.map((seat) => seat.seatId),
      };
    });
  } catch (error) {
    logger.error({ error, orderId: input.orderId }, 'Could not mark a payment for review');
    throw serviceUnavailable('Payment review is temporarily unavailable');
  }

  if (result && result.outcome !== 'ALREADY_CONFIRMED') {
    await afterCommit(result, false);
  }

  return result;
}

/**
 * The single confirmation path used by both browser verification and webhooks.
 * The booking row is locked first; SeatAllocation.seatId is the final unique
 * authority against double booking.
 */
export async function confirmVerifiedPayment(
  input: VerifiedPayment,
  options: { skipHoldCheck?: boolean } = {},
): Promise<ConfirmationResult> {
  const payment = await prisma.payment.findUnique({
    where: { providerOrderId: input.orderId },
    include: {
      booking: {
        include: {
          event: { select: { status: true, startsAt: true } },
          seats: { select: { seatId: true } },
        },
      },
    },
  });

  if (!payment) {
    throw notFound('Payment order not found');
  }

  const booking = payment.booking;

  if (payment.amountMinor !== input.amountMinor || booking.amountMinor !== input.amountMinor) {
    throw unprocessable('Payment amount does not match the booking total.');
  }

  if (payment.currency !== input.currency || booking.currency !== input.currency) {
    throw unprocessable('Payment currency does not match the booking currency.');
  }

  if (await uniqueProviderPaymentConflict(input.paymentId, payment.id)) {
    throw conflict('This payment has already been used for another booking.', 'PAYMENT_CONFLICT');
  }

  const seatIds = booking.seats.map((seat) => seat.seatId);

  if (payment.providerPaymentId && payment.providerPaymentId !== input.paymentId) {
    if (booking.status === 'CONFIRMED') {
      throw conflict('This booking is already confirmed with a different payment.', 'PAYMENT_CONFLICT');
    }
  }

  if (booking.status === 'CONFIRMED') {
    if (!payment.providerPaymentId) {
      await prisma.payment.update({
        where: { id: payment.id },
        data: {
          status: 'CAPTURED',
          providerPaymentId: input.paymentId,
          method: input.method,
          verifiedAt: new Date(),
        },
      });
    }

    return {
      outcome: 'ALREADY_CONFIRMED',
      bookingId: booking.id,
      userId: booking.userId,
      eventId: booking.eventId,
      holdId: booking.holdId,
      seatIds,
    };
  }

  if (booking.status !== 'PENDING_PAYMENT' || booking.expiresAt <= new Date()) {
    const reviewed = await markPaymentReview(input);
    return (
      reviewed ?? {
        outcome: 'PAYMENT_REVIEW',
        bookingId: booking.id,
        userId: booking.userId,
        eventId: booking.eventId,
        holdId: booking.holdId,
        seatIds,
      }
    );
  }

  if (!options.skipHoldCheck) {
    const ownsSeats = await holdStillOwnsSeats({
      userId: booking.userId,
      holdId: booking.holdId,
      eventId: booking.eventId,
      seatIds,
    });

    if (!ownsSeats) {
      const reviewed = await markPaymentReview(input);
      if (reviewed) return reviewed;
      throw conflict('This hold no longer owns its seats.', 'SEATS_UNAVAILABLE');
    }
  }

  let result: ConfirmationResult | null = null;
  let needsReview = false;

  try {
    result = await prisma.$transaction(async (tx) => {
      const locked = await tx.$queryRaw<Array<{ id: string }>>`
        SELECT "id" FROM "Booking" WHERE "id" = CAST(${booking.id} AS uuid) FOR UPDATE
      `;

      if (locked.length === 0) {
        needsReview = true;
        return null;
      }

      const fresh = await tx.booking.findUnique({
        where: { id: booking.id },
        include: {
          event: { select: { status: true, startsAt: true } },
          seats: { select: { seatId: true, priceMinor: true } },
        },
      });

      if (!fresh) {
        needsReview = true;
        return null;
      }

      if (fresh.status === 'CONFIRMED') {
        return {
          outcome: 'ALREADY_CONFIRMED' as const,
          bookingId: fresh.id,
          userId: fresh.userId,
          eventId: fresh.eventId,
          holdId: fresh.holdId,
          seatIds: fresh.seats.map((seat) => seat.seatId),
        };
      }

      if (
        fresh.status !== 'PENDING_PAYMENT' ||
        fresh.expiresAt <= new Date() ||
        fresh.event.status !== 'PUBLISHED' ||
        fresh.event.startsAt <= new Date()
      ) {
        needsReview = true;
        return null;
      }

      const allocated = await tx.seatAllocation.findMany({
        where: { seatId: { in: fresh.seats.map((seat) => seat.seatId) } },
        select: { seatId: true },
      });

      if (allocated.length > 0) {
        needsReview = true;
        return null;
      }

      const sortedSeats = [...fresh.seats].sort((a, b) => a.seatId.localeCompare(b.seatId));

      await tx.seatAllocation.createMany({
        data: sortedSeats.map((seat) => ({
          seatId: seat.seatId,
          bookingId: fresh.id,
          priceMinor: seat.priceMinor,
        })),
      });

      await tx.bookingSeat.updateMany({
        where: { bookingId: fresh.id, status: 'PENDING' },
        data: { status: 'CONFIRMED' },
      });

      await tx.ticket.createMany({
        data: sortedSeats.map((seat) => ({
          bookingId: fresh.id,
          seatId: seat.seatId,
          eventId: fresh.eventId,
          qrVersion: 1,
          status: 'VALID',
        })),
      });

      await tx.payment.update({
        where: { id: payment.id },
        data: {
          status: 'CAPTURED',
          providerPaymentId: input.paymentId,
          method: input.method,
          verifiedAt: new Date(),
        },
      });

      await tx.booking.update({
        where: { id: fresh.id },
        data: { status: 'CONFIRMED', confirmedAt: new Date() },
      });

      return {
        outcome: 'CONFIRMED' as const,
        bookingId: fresh.id,
        userId: fresh.userId,
        eventId: fresh.eventId,
        holdId: fresh.holdId,
        seatIds: sortedSeats.map((seat) => seat.seatId),
      };
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      needsReview = true;
    } else {
      throw error;
    }
  }

  if (needsReview || !result) {
    const reviewed = await markPaymentReview(input);

    if (reviewed) return reviewed;

    throw conflict('This payment could not be confirmed safely.', 'PAYMENT_CONFLICT');
  }

  await afterCommit(result, result.outcome === 'CONFIRMED');
  return result;
}

export async function verifyPaymentForUser(
  userId: string,
  input: { orderId: string; paymentId: string; signature: string },
): Promise<PaymentVerifyResponse> {
  const payment = await prisma.payment.findUnique({
    where: { providerOrderId: input.orderId },
    include: { booking: { select: { id: true, userId: true } } },
  });

  if (!payment || payment.booking.userId !== userId) {
    throw notFound('Payment order not found');
  }

  if (!verifyProviderSignature(input.orderId, input.paymentId, input.signature)) {
    throw unprocessable('Payment signature is invalid.');
  }

  const providerPayment = await fetchProviderPayment(input.paymentId);

  if (providerPayment.orderId !== payment.providerOrderId) {
    throw unprocessable('Payment order does not match this booking.');
  }

  if (providerPayment.status === 'failed') {
    if (payment.status !== 'REFUND_REQUIRED' && payment.status !== 'CAPTURED') {
      await prisma.payment.update({ where: { id: payment.id }, data: { status: 'FAILED' } });
    }
    throw conflict('The payment did not complete.', 'PAYMENT_FAILED');
  }

  if (providerPayment.status !== 'captured') {
    throw conflict('The payment is not captured yet.', 'PAYMENT_NOT_CAPTURED');
  }

  if (
    providerPayment.amountMinor !== payment.amountMinor ||
    providerPayment.currency !== payment.currency
  ) {
    await markPaymentReview({
      orderId: input.orderId,
      paymentId: providerPayment.id,
      amountMinor: providerPayment.amountMinor,
      currency: providerPayment.currency,
      method: providerPayment.method,
    });
    throw unprocessable('Payment amount or currency does not match this booking.');
  }

  const outcome = await confirmVerifiedPayment({
    orderId: input.orderId,
    paymentId: providerPayment.id,
    amountMinor: providerPayment.amountMinor,
    currency: providerPayment.currency,
    method: providerPayment.method,
  });

  const booking = await getBookingDetail(userId, payment.booking.id);
  const message =
    outcome.outcome === 'CONFIRMED'
      ? 'Payment verified. Your seats are confirmed.'
      : outcome.outcome === 'ALREADY_CONFIRMED'
        ? 'This payment was already verified.'
        : 'Payment captured, but the booking needs a manual review. No duplicate seats were issued.';

  return {
    booking: booking.booking,
    outcome: outcome.outcome,
    message,
  };
}

export async function mockCompletePayment(
  userId: string,
  bookingId: string,
  outcome: 'success' | 'failure',
): Promise<MockPaymentResult> {
  if (getPaymentMode() !== 'mock') {
    throw notFound('The mock payment gateway is not enabled');
  }

  const booking = await prisma.booking.findFirst({
    where: { id: bookingId, userId },
    include: { payments: { take: 1 } },
  });

  if (!booking) throw notFound('Booking not found');

  const payment = booking.payments[0];

  if (!payment) {
    throw conflict('This booking does not have a payment order.', 'PAYMENT_NOT_READY');
  }

  if (booking.status !== 'PENDING_PAYMENT' || booking.expiresAt <= new Date()) {
    throw conflict('This checkout has expired.', 'BOOKING_EXPIRED');
  }

  if (outcome === 'failure') {
    if (payment.status !== 'CAPTURED' && payment.status !== 'REFUND_REQUIRED') {
      await prisma.payment.update({ where: { id: payment.id }, data: { status: 'FAILED' } });
    }

    return {
      result: 'failed',
      message: 'The simulated payment failed. No money moved.',
      testMode: true,
    };
  }

  const captured = await createMockCapturedPayment({
    orderId: payment.providerOrderId,
    amountMinor: payment.amountMinor,
    currency: payment.currency,
  });

  return {
    result: 'captured',
    orderId: payment.providerOrderId,
    paymentId: captured.paymentId,
    signature: signProviderPayment(payment.providerOrderId, captured.paymentId),
    testMode: true,
  };
}

export async function markPaymentFailed(
  orderId: string,
  paymentId?: string | null,
): Promise<boolean> {
  const payment = await prisma.payment.findUnique({
    where: { providerOrderId: orderId },
    include: { booking: { select: { status: true } } },
  });

  if (!payment || payment.booking.status === 'CONFIRMED') return false;
  if (payment.status === 'CAPTURED' || payment.status === 'REFUND_REQUIRED') return false;

  await prisma.payment.update({
    where: { id: payment.id },
    data: {
      status: 'FAILED',
      ...(payment.providerPaymentId ? {} : paymentId ? { providerPaymentId: paymentId } : {}),
    },
  });

  return true;
}

/** Used by reconciliation; kept separate so webhook/verify dedupe stays shared. */
export async function flagCapturedUnconfirmedPayments(): Promise<number> {
  const payments = await prisma.payment.findMany({
    where: {
      status: 'CAPTURED',
      booking: { status: { not: 'CONFIRMED' } },
    },
    take: 50,
    select: {
      providerOrderId: true,
      providerPaymentId: true,
      amountMinor: true,
      currency: true,
      method: true,
    },
  });

  let flagged = 0;

  for (const payment of payments) {
    if (!payment.providerPaymentId) continue;

    const reviewed = await markPaymentReview({
      orderId: payment.providerOrderId,
      paymentId: payment.providerPaymentId,
      amountMinor: payment.amountMinor,
      currency: payment.currency,
      method: payment.method,
    });

    if (reviewed) flagged += 1;
  }

  return flagged;
}
