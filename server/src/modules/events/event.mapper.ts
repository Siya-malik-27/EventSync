import { Prisma } from '@prisma/client';
import type {
  EventCategory,
  EventDetail,
  EventSummary,
  OrganizerEventDetail,
  OrganizerEventSummary,
  SeatSectionDetail,
} from '@eventsync/shared';

export const publicSummaryInclude = {
  organizer: { select: { name: true } },
  sections: {
    select: {
      priceMinor: true,
      _count: { select: { seats: true } },
    },
  },
} satisfies Prisma.EventInclude;

export const publicDetailInclude = {
  organizer: { select: { name: true } },
  sections: {
    orderBy: { sortOrder: 'asc' },
    select: {
      id: true,
      name: true,
      priceMinor: true,
      currency: true,
      rowCount: true,
      seatsPerRow: true,
      sortOrder: true,
      _count: { select: { seats: true } },
    },
  },
} satisfies Prisma.EventInclude;

export const organizerSummaryInclude = {
  sections: {
    select: {
      _count: { select: { seats: true } },
    },
  },
} satisfies Prisma.EventInclude;

export const organizerDetailInclude = {
  sections: {
    orderBy: { sortOrder: 'asc' },
    select: {
      id: true,
      name: true,
      priceMinor: true,
      currency: true,
      rowCount: true,
      seatsPerRow: true,
      sortOrder: true,
      _count: { select: { seats: true } },
    },
  },
} satisfies Prisma.EventInclude;

type PublicSummaryRow = Prisma.EventGetPayload<{ include: typeof publicSummaryInclude }>;
type PublicDetailRow = Prisma.EventGetPayload<{ include: typeof publicDetailInclude }>;
type OrganizerSummaryRow = Prisma.EventGetPayload<{ include: typeof organizerSummaryInclude }>;
type OrganizerDetailRow = Prisma.EventGetPayload<{ include: typeof organizerDetailInclude }>;
type SectionWithCount = {
  id: string;
  name: string;
  priceMinor: number;
  currency: string;
  rowCount: number;
  seatsPerRow: number;
  sortOrder: number;
  _count: { seats: number };
};

function sectionSummary(section: SectionWithCount): SeatSectionDetail {
  return {
    id: section.id,
    name: section.name,
    priceMinor: section.priceMinor,
    currency: section.currency,
    rowCount: section.rowCount,
    seatsPerRow: section.seatsPerRow,
    seatCount: section._count.seats,
    sortOrder: section.sortOrder,
  };
}

function seatCount(sections: Array<{ _count: { seats: number } }>): number {
  return sections.reduce((total, section) => total + section._count.seats, 0);
}

function minPrice(sections: Array<{ priceMinor: number }>): number {
  if (sections.length === 0) return 0;
  return Math.min(...sections.map((section) => section.priceMinor));
}

function summaryFields(event: PublicSummaryRow) {
  return {
    id: event.id,
    title: event.title,
    description: event.description,
    category: event.category as EventCategory,
    venueName: event.venueName,
    city: event.city,
    imageUrl: event.imageUrl,
    startsAt: event.startsAt.toISOString(),
    endsAt: event.endsAt?.toISOString() ?? null,
    timezone: event.timezone,
    minPriceMinor: minPrice(event.sections),
    currency: event.currency,
    seatCount: seatCount(event.sections),
    sectionCount: event.sections.length,
    organizerName: event.organizer.name,
  };
}

export function toEventSummary(event: PublicSummaryRow): EventSummary {
  return summaryFields(event);
}

export function toEventDetail(event: PublicDetailRow): EventDetail {
  return {
    ...summaryFields(event),
    address: event.address,
    maxSeatsPerOrder: event.maxSeatsPerOrder,
    publishedAt: event.publishedAt?.toISOString() ?? null,
    sections: event.sections.map(sectionSummary),
  };
}

export function toOrganizerEventSummary(event: OrganizerSummaryRow): OrganizerEventSummary {
  return {
    id: event.id,
    title: event.title,
    category: event.category as EventCategory,
    venueName: event.venueName,
    city: event.city,
    imageUrl: event.imageUrl,
    startsAt: event.startsAt.toISOString(),
    status: event.status,
    sectionCount: event.sections.length,
    seatCount: seatCount(event.sections),
    updatedAt: event.updatedAt.toISOString(),
  };
}

export function toOrganizerEventDetail(event: OrganizerDetailRow): OrganizerEventDetail {
  return {
    id: event.id,
    title: event.title,
    description: event.description,
    category: event.category as EventCategory,
    venueName: event.venueName,
    address: event.address,
    city: event.city,
    imageUrl: event.imageUrl,
    startsAt: event.startsAt.toISOString(),
    endsAt: event.endsAt?.toISOString() ?? null,
    timezone: event.timezone,
    status: event.status,
    currency: event.currency,
    maxSeatsPerOrder: event.maxSeatsPerOrder,
    publishedAt: event.publishedAt?.toISOString() ?? null,
    createdAt: event.createdAt.toISOString(),
    updatedAt: event.updatedAt.toISOString(),
    sectionCount: event.sections.length,
    seatCount: seatCount(event.sections),
    sections: event.sections.map(sectionSummary),
  };
}
