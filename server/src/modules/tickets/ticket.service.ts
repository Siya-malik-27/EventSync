import type { Ticket } from '@prisma/client';
import type {
  BookingEventSummary,
  TicketDetail,
  TicketResponse,
  TicketSummary,
  TicketVerifyResponse,
  UserRole,
} from '@eventsync/shared';
import { conflict, forbidden, notFound, unprocessable } from '../../lib/errors';
import { prisma } from '../../lib/prisma';
import { signTicketToken, verifyTicketToken } from './ticket.crypto';

const ticketInclude = {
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
  event: {
    select: {
      id: true,
      title: true,
      venueName: true,
      city: true,
      imageUrl: true,
      startsAt: true,
      timezone: true,
      organizerId: true,
    },
  },
  booking: {
    select: {
      userId: true,
      reference: true,
      status: true,
    },
  },
} as const;

type TicketWithRelations = Ticket & {
  seat: {
    id: string;
    rowLabel: string;
    seatNumber: number;
    priceMinor: number;
    currency: string;
    section: { name: string };
  };
  event: {
    id: string;
    title: string;
    venueName: string;
    city: string;
    imageUrl: string | null;
    startsAt: Date;
    timezone: string;
    organizerId: string;
  };
  booking: {
    userId: string;
    reference: string;
    status: string;
  };
};

function serializeSummary(ticket: TicketWithRelations): TicketSummary {
  return {
    id: ticket.id,
    status: ticket.status,
    qrVersion: ticket.qrVersion,
    issuedAt: ticket.issuedAt.toISOString(),
    redeemedAt: ticket.redeemedAt?.toISOString() ?? null,
    seat: {
      id: ticket.seat.id,
      rowLabel: ticket.seat.rowLabel,
      seatNumber: ticket.seat.seatNumber,
      sectionName: ticket.seat.section.name,
      priceMinor: ticket.seat.priceMinor,
      currency: ticket.seat.currency,
    },
  };
}

function serializeDetail(ticket: TicketWithRelations): TicketDetail {
  const token = signTicketToken(ticket.id, ticket.qrVersion);

  return {
    ...serializeSummary(ticket),
    event: serializeEvent(ticket),
    bookingReference: ticket.booking.reference,
    qrToken: token,
    qrPayload: token,
  };
}

function serializeEvent(ticket: TicketWithRelations): BookingEventSummary {
  return {
    id: ticket.event.id,
    title: ticket.event.title,
    venueName: ticket.event.venueName,
    city: ticket.event.city,
    imageUrl: ticket.event.imageUrl,
    startsAt: ticket.event.startsAt.toISOString(),
    timezone: ticket.event.timezone,
  };
}

async function findTicket(ticketId: string): Promise<TicketWithRelations | null> {
  return prisma.ticket.findUnique({
    where: { id: ticketId },
    include: ticketInclude,
  });
}

export async function getTicketForUser(
  userId: string,
  role: UserRole,
  ticketId: string,
): Promise<TicketResponse> {
  const ticket = await findTicket(ticketId);

  if (!ticket) throw notFound('Ticket not found');

  const canView =
    ticket.booking.userId === userId ||
    role === 'ADMIN' ||
    (role === 'ORGANIZER' && ticket.event.organizerId === userId);

  if (!canView) {
    throw notFound('Ticket not found');
  }

  return {
    ticket: serializeDetail(ticket),
    serverTime: new Date().toISOString(),
  };
}

function assertCanVerify(
  ticket: TicketWithRelations,
  userId: string,
  role: UserRole,
): void {
  if (role === 'ADMIN') return;

  if (role !== 'ORGANIZER' || ticket.event.organizerId !== userId) {
    throw forbidden('You can only verify tickets for your own events');
  }
}

export async function verifyOrRedeemTicket(
  userId: string,
  role: UserRole,
  token: string,
  redeem: boolean,
): Promise<TicketVerifyResponse> {
  const parsed = verifyTicketToken(token);

  if (!parsed) {
    throw unprocessable('This ticket QR code is invalid or has been tampered with.');
  }

  const ticket = await findTicket(parsed.ticketId);

  if (!ticket) {
    throw notFound('Ticket not found');
  }

  assertCanVerify(ticket, userId, role);

  if (ticket.qrVersion !== parsed.qrVersion) {
    throw conflict('This ticket has been reissued. Use the latest QR code.', 'TICKET_REISSUED');
  }

  if (ticket.booking.status !== 'CONFIRMED') {
    throw conflict('This ticket is not attached to a confirmed booking.', 'TICKET_INVALID');
  }

  if (ticket.status === 'VOID') {
    throw conflict('This ticket has been voided.', 'TICKET_VOID');
  }

  if (!redeem) {
    return {
      valid: true,
      redeemedNow: false,
      alreadyRedeemed: ticket.status === 'REDEEMED',
      ticket: serializeSummary(ticket),
      event: serializeEvent(ticket),
      message:
        ticket.status === 'REDEEMED'
          ? 'This ticket has already been redeemed.'
          : 'Ticket is valid and ready to be redeemed.',
      serverTime: new Date().toISOString(),
    };
  }

  if (ticket.status === 'REDEEMED') {
    return {
      valid: true,
      redeemedNow: false,
      alreadyRedeemed: true,
      ticket: serializeSummary(ticket),
      event: serializeEvent(ticket),
      message: 'This ticket was already redeemed. No second entry was created.',
      serverTime: new Date().toISOString(),
    };
  }

  const redeemed = await prisma.$transaction(async (tx) => {
    const locked = await tx.$queryRaw<Array<{ id: string }>>`
      SELECT "id" FROM "Ticket" WHERE "id" = CAST(${ticket.id} AS uuid) FOR UPDATE
    `;

    if (locked.length === 0) {
      throw notFound('Ticket not found');
    }

    const fresh = await tx.ticket.findUniqueOrThrow({
      where: { id: ticket.id },
      include: ticketInclude,
    });

    if (fresh.status === 'REDEEMED') {
      return { ticket: fresh, redeemedNow: false };
    }

    if (fresh.status === 'VOID') {
      throw conflict('This ticket has been voided.', 'TICKET_VOID');
    }

    const updated = await tx.ticket.update({
      where: { id: fresh.id },
      data: {
        status: 'REDEEMED',
        redeemedAt: new Date(),
        redeemedById: userId,
      },
      include: ticketInclude,
    });

    return { ticket: updated, redeemedNow: true };
  });

  return {
    valid: true,
    redeemedNow: redeemed.redeemedNow,
    alreadyRedeemed: !redeemed.redeemedNow,
    ticket: serializeSummary(redeemed.ticket),
    event: serializeEvent(redeemed.ticket),
    message: redeemed.redeemedNow
      ? 'Ticket redeemed. This QR code cannot create a second entry.'
      : 'This ticket was already redeemed. No second entry was created.',
    serverTime: new Date().toISOString(),
  };
}
