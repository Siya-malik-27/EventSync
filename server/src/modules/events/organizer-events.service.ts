import { Prisma } from '@prisma/client';
import type {
  CreateEventInput,
  OrganizerEventDetail,
  OrganizerEventListResponse,
  SeatSectionInput,
  UpdateEventInput,
} from '@eventsync/shared';
import { conflict, notFound, unprocessable } from '../../lib/errors';
import { prisma } from '../../lib/prisma';
import {
  organizerDetailInclude,
  organizerSummaryInclude,
  toOrganizerEventDetail,
  toOrganizerEventSummary,
} from './event.mapper';

const MAX_SEATS_PER_EVENT = 1_000;

function isUniqueConstraint(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002';
}

function rowLabel(index: number): string {
  let value = index;
  let label = '';

  do {
    label = String.fromCharCode(65 + (value % 26)) + label;
    value = Math.floor(value / 26) - 1;
  } while (value >= 0);

  return label;
}

function buildSeats({
  eventId,
  sectionId,
  priceMinor,
  currency,
  rowCount,
  seatsPerRow,
}: {
  eventId: string;
  sectionId: string;
  priceMinor: number;
  currency: string;
  rowCount: number;
  seatsPerRow: number;
}) {
  return Array.from({ length: rowCount }, (_, rowIndex) =>
    Array.from({ length: seatsPerRow }, (_, seatIndex) => ({
      eventId,
      sectionId,
      rowLabel: rowLabel(rowIndex),
      seatNumber: seatIndex + 1,
      priceMinor,
      currency,
    })),
  ).flat();
}

async function getOrganizerEventRow(organizerId: string, eventId: string) {
  const event = await prisma.event.findFirst({
    where: { id: eventId, organizerId },
    include: organizerDetailInclude,
  });

  if (!event) {
    throw notFound('Event not found');
  }

  return event;
}

async function detailFor(organizerId: string, eventId: string): Promise<OrganizerEventDetail> {
  return toOrganizerEventDetail(await getOrganizerEventRow(organizerId, eventId));
}

function assertDraft(status: string): void {
  if (status !== 'DRAFT') {
    throw conflict(
      'Seat layout and pricing can only be changed while the event is a draft.',
      'EVENT_LAYOUT_LOCKED',
    );
  }
}

function totalSeats(sections: Array<{ _count: { seats: number } }>): number {
  return sections.reduce((total, section) => total + section._count.seats, 0);
}

export async function listOrganizerEvents(
  organizerId: string,
): Promise<OrganizerEventListResponse> {
  const events = await prisma.event.findMany({
    where: { organizerId },
    include: organizerSummaryInclude,
    orderBy: [{ updatedAt: 'desc' }, { id: 'desc' }],
    take: 100,
  });

  return { events: events.map(toOrganizerEventSummary) };
}

export async function createEvent(
  organizerId: string,
  input: CreateEventInput,
): Promise<OrganizerEventDetail> {
  const event = await prisma.event.create({
    data: {
      organizerId,
      title: input.title,
      description: input.description ?? '',
      category: input.category,
      venueName: input.venueName,
      address: input.address,
      city: input.city,
      imageUrl: input.imageUrl,
      startsAt: new Date(input.startsAt),
      endsAt: input.endsAt ? new Date(input.endsAt) : null,
      timezone: input.timezone,
      maxSeatsPerOrder: input.maxSeatsPerOrder,
      status: 'DRAFT',
    },
  });

  return detailFor(organizerId, event.id);
}

export async function getOrganizerEvent(
  organizerId: string,
  eventId: string,
): Promise<OrganizerEventDetail> {
  return detailFor(organizerId, eventId);
}

export async function updateEvent(
  organizerId: string,
  eventId: string,
  input: UpdateEventInput,
): Promise<OrganizerEventDetail> {
  const event = await getOrganizerEventRow(organizerId, eventId);

  if (event.status === 'ARCHIVED') {
    throw conflict('Archived events cannot be edited.', 'EVENT_ARCHIVED');
  }

  const nextStartsAt = input.startsAt ? new Date(input.startsAt) : event.startsAt;
  const nextEndsAt = input.endsAt ? new Date(input.endsAt) : event.endsAt;

  if (nextEndsAt && nextEndsAt <= nextStartsAt) {
    throw unprocessable('End time must be after the start time');
  }

  if (event.status === 'PUBLISHED' && nextStartsAt <= new Date()) {
    throw unprocessable('A published event must start in the future');
  }

  if (
    event.status === 'PUBLISHED' &&
    input.description !== undefined &&
    input.description.trim().length < 40
  ) {
    throw unprocessable('A published event needs a description of at least 40 characters');
  }

  if (
    event.status === 'PUBLISHED' &&
    input.maxSeatsPerOrder !== undefined &&
    input.maxSeatsPerOrder > totalSeats(event.sections)
  ) {
    throw unprocessable('Max seats per order cannot exceed the total seat count');
  }

  const data: Prisma.EventUpdateInput = {};

  if (input.title !== undefined) data.title = input.title;
  if (input.description !== undefined) data.description = input.description;
  if (input.category !== undefined) data.category = input.category;
  if (input.venueName !== undefined) data.venueName = input.venueName;
  if (input.address !== undefined) data.address = input.address;
  if (input.city !== undefined) data.city = input.city;
  if (input.imageUrl !== undefined) data.imageUrl = input.imageUrl;
  if (input.startsAt !== undefined) data.startsAt = new Date(input.startsAt);
  if (input.endsAt !== undefined) data.endsAt = new Date(input.endsAt);
  if (input.timezone !== undefined) data.timezone = input.timezone;
  if (input.maxSeatsPerOrder !== undefined) {
    data.maxSeatsPerOrder = input.maxSeatsPerOrder;
  }

  await prisma.event.update({ where: { id: event.id }, data });

  return detailFor(organizerId, eventId);
}

export async function createSeatSection(
  organizerId: string,
  eventId: string,
  input: SeatSectionInput,
): Promise<OrganizerEventDetail> {
  const event = await getOrganizerEventRow(organizerId, eventId);
  assertDraft(event.status);

  const requestedSeats = input.rowCount * input.seatsPerRow;
  const currentSeats = totalSeats(event.sections);

  if (currentSeats + requestedSeats > MAX_SEATS_PER_EVENT) {
    throw unprocessable('An event cannot exceed 1,000 seats', {
      maxSeats: MAX_SEATS_PER_EVENT,
      currentSeats,
      requestedSeats,
    });
  }

  try {
    await prisma.$transaction(async (tx) => {
      const section = await tx.seatSection.create({
        data: {
          eventId,
          name: input.name,
          priceMinor: input.priceMinor,
          currency: event.currency,
          rowCount: input.rowCount,
          seatsPerRow: input.seatsPerRow,
          sortOrder: input.sortOrder,
        },
      });

      await tx.seat.createMany({
        data: buildSeats({
          eventId,
          sectionId: section.id,
          priceMinor: input.priceMinor,
          currency: event.currency,
          rowCount: input.rowCount,
          seatsPerRow: input.seatsPerRow,
        }),
      });
    });
  } catch (error) {
    if (isUniqueConstraint(error)) {
      throw conflict('A section with this name already exists.', 'SECTION_NAME_TAKEN');
    }
    throw error;
  }

  return detailFor(organizerId, eventId);
}

export async function updateSeatSection(
  organizerId: string,
  eventId: string,
  sectionId: string,
  input: SeatSectionInput,
): Promise<OrganizerEventDetail> {
  const event = await getOrganizerEventRow(organizerId, eventId);
  assertDraft(event.status);

  const section = event.sections.find((item) => item.id === sectionId);

  if (!section) {
    throw notFound('Seat section not found');
  }

  const requestedSeats = input.rowCount * input.seatsPerRow;
  const nextTotal = totalSeats(event.sections) - section._count.seats + requestedSeats;

  if (nextTotal > MAX_SEATS_PER_EVENT) {
    throw unprocessable('An event cannot exceed 1,000 seats', {
      maxSeats: MAX_SEATS_PER_EVENT,
      currentSeats: totalSeats(event.sections),
      requestedSeats,
    });
  }

  try {
    await prisma.$transaction(async (tx) => {
      await tx.seatSection.update({
        where: { id: section.id },
        data: {
          name: input.name,
          priceMinor: input.priceMinor,
          rowCount: input.rowCount,
          seatsPerRow: input.seatsPerRow,
          sortOrder: input.sortOrder,
        },
      });

      await tx.seat.deleteMany({ where: { sectionId: section.id } });
      await tx.seat.createMany({
        data: buildSeats({
          eventId,
          sectionId: section.id,
          priceMinor: input.priceMinor,
          currency: event.currency,
          rowCount: input.rowCount,
          seatsPerRow: input.seatsPerRow,
        }),
      });
    });
  } catch (error) {
    if (isUniqueConstraint(error)) {
      throw conflict('A section with this name already exists.', 'SECTION_NAME_TAKEN');
    }
    throw error;
  }

  return detailFor(organizerId, eventId);
}

export async function deleteSeatSection(
  organizerId: string,
  eventId: string,
  sectionId: string,
): Promise<OrganizerEventDetail> {
  const event = await getOrganizerEventRow(organizerId, eventId);
  assertDraft(event.status);

  const result = await prisma.seatSection.deleteMany({
    where: { id: sectionId, eventId },
  });

  if (result.count === 0) {
    throw notFound('Seat section not found');
  }

  return detailFor(organizerId, eventId);
}

export async function publishEvent(
  organizerId: string,
  eventId: string,
): Promise<OrganizerEventDetail> {
  const event = await getOrganizerEventRow(organizerId, eventId);

  if (event.status === 'PUBLISHED') {
    return toOrganizerEventDetail(event);
  }

  if (event.status === 'ARCHIVED') {
    throw conflict('Archived events cannot be published.', 'EVENT_ARCHIVED');
  }

  const seats = totalSeats(event.sections);
  const issues: Array<{ field: string; message: string }> = [];

  if (event.description.trim().length < 40) {
    issues.push({
      field: 'description',
      message: 'Add a description of at least 40 characters.',
    });
  }

  if (!event.imageUrl) {
    issues.push({ field: 'imageUrl', message: 'Add a cover image URL.' });
  }

  if (event.startsAt <= new Date()) {
    issues.push({ field: 'startsAt', message: 'The start time must be in the future.' });
  }

  if (event.endsAt && event.endsAt <= event.startsAt) {
    issues.push({ field: 'endsAt', message: 'The end time must be after the start time.' });
  }

  if (event.sections.length === 0) {
    issues.push({ field: 'sections', message: 'Add at least one seat section.' });
  }

  if (seats === 0) {
    issues.push({ field: 'sections', message: 'The event needs at least one seat.' });
  }

  if (seats > MAX_SEATS_PER_EVENT) {
    issues.push({ field: 'sections', message: 'An event cannot exceed 1,000 seats.' });
  }

  if (event.maxSeatsPerOrder > seats) {
    issues.push({
      field: 'maxSeatsPerOrder',
      message: 'Max seats per order cannot exceed the total seat count.',
    });
  }

  for (const section of event.sections) {
    if (section._count.seats !== section.rowCount * section.seatsPerRow) {
      issues.push({
        field: `section:${section.id}`,
        message: `Section "${section.name}" has an inconsistent seat layout.`,
      });
    }
  }

  if (issues.length > 0) {
    throw unprocessable('Event is not ready to publish', { issues });
  }

  await prisma.event.update({
    where: { id: event.id },
    data: { status: 'PUBLISHED', publishedAt: new Date() },
  });

  return detailFor(organizerId, eventId);
}

export async function unpublishEvent(
  organizerId: string,
  eventId: string,
): Promise<OrganizerEventDetail> {
  const event = await getOrganizerEventRow(organizerId, eventId);

  if (event.status === 'UNPUBLISHED') {
    return toOrganizerEventDetail(event);
  }

  if (event.status === 'ARCHIVED') {
    throw conflict('Archived events cannot be unpublished.', 'EVENT_ARCHIVED');
  }

  if (event.status === 'DRAFT') {
    throw conflict('Only published events can be unpublished.', 'EVENT_NOT_PUBLISHED');
  }

  await prisma.event.update({
    where: { id: event.id },
    data: { status: 'UNPUBLISHED' },
  });

  return detailFor(organizerId, eventId);
}

export async function archiveEvent(
  organizerId: string,
  eventId: string,
): Promise<OrganizerEventDetail> {
  const event = await getOrganizerEventRow(organizerId, eventId);

  if (event.status === 'ARCHIVED') {
    return toOrganizerEventDetail(event);
  }

  await prisma.event.update({
    where: { id: event.id },
    data: { status: 'ARCHIVED' },
  });

  return detailFor(organizerId, eventId);
}
