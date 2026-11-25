import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { prisma } from '../src/lib/prisma';
import { resetDatabase } from './helpers/db';
import {
  createPublishedEvent,
  createTestUser,
  futureDate,
} from './helpers/events';

describe('public event discovery and detail', () => {
  const app = createApp();

  beforeEach(async () => {
    await resetDatabase();
  });

  it('lists only published events that start in the future', async () => {
    const organizer = await createTestUser('ORGANIZER');

    const published = await createPublishedEvent(organizer.user.id, {
      title: 'Open Room',
      startsAt: futureDate(5),
    });

    await prisma.event.create({
      data: {
        organizerId: organizer.user.id,
        title: 'Still A Draft',
        description: 'A draft that should never appear in public discovery, no matter how good.',
        category: 'Comedy',
        venueName: 'Backstage',
        city: 'Mumbai',
        startsAt: futureDate(6),
        timezone: 'Asia/Kolkata',
        status: 'DRAFT',
      },
    });

    await prisma.event.create({
      data: {
        organizerId: organizer.user.id,
        title: 'Pulled From Sale',
        description: 'An unpublished room that should stay out of public discovery listings.',
        category: 'Theatre',
        venueName: 'Prithvi',
        city: 'Mumbai',
        startsAt: futureDate(4),
        timezone: 'Asia/Kolkata',
        status: 'UNPUBLISHED',
      },
    });

    await prisma.event.create({
      data: {
        organizerId: organizer.user.id,
        title: 'Last Week',
        description: 'A published event whose date has passed and should not be bookable.',
        category: 'Festivals',
        venueName: 'Old Grounds',
        city: 'Pune',
        startsAt: futureDate(-3),
        timezone: 'Asia/Kolkata',
        status: 'PUBLISHED',
        publishedAt: futureDate(-10),
      },
    });

    const response = await request(app).get('/api/v1/events').expect(200);

    expect(response.body.data.events).toHaveLength(1);
    expect(response.body.data.events[0]).toMatchObject({
      id: published.id,
      title: 'Open Room',
      sectionCount: 1,
      seatCount: 4,
      minPriceMinor: 125_000,
      currency: 'INR',
    });
    expect(response.body.data.nextCursor).toBeNull();
  });

  it('returns published event detail with ordered sections and pricing', async () => {
    const organizer = await createTestUser('ORGANIZER');
    const event = await createPublishedEvent(organizer.user.id, {
      title: 'Detail Room',
      priceMinor: 99_000,
    });

    await prisma.seatSection.create({
      data: {
        eventId: event.id,
        name: 'Balcony',
        priceMinor: 65_000,
        currency: 'INR',
        rowCount: 1,
        seatsPerRow: 3,
        sortOrder: 1,
      },
    });

    const response = await request(app).get(`/api/v1/events/${event.id}`).expect(200);
    const detail = response.body.data.event;

    expect(detail).toMatchObject({
      id: event.id,
      title: 'Detail Room',
      city: 'Bengaluru',
      organizerName: organizer.user.name,
      maxSeatsPerOrder: 4,
    });
    expect(detail.sections).toHaveLength(2);
    expect(detail.sections[0]).toMatchObject({ name: 'Floor', priceMinor: 99_000 });
    expect(detail.sections[1]).toMatchObject({ name: 'Balcony', priceMinor: 65_000 });
  });

  it('hides non-published events behind a 404', async () => {
    const organizer = await createTestUser('ORGANIZER');

    const draft = await prisma.event.create({
      data: {
        organizerId: organizer.user.id,
        title: 'Hidden Draft',
        description: 'Not yet public.',
        category: 'Workshops',
        venueName: 'Studio',
        city: 'Goa',
        startsAt: futureDate(9),
        timezone: 'Asia/Kolkata',
        status: 'DRAFT',
      },
    });

    const unpublished = await prisma.event.create({
      data: {
        organizerId: organizer.user.id,
        title: 'Pulled Room',
        description: 'Pulled from sale.',
        category: 'Theatre',
        venueName: 'Hall',
        city: 'Delhi',
        startsAt: futureDate(8),
        timezone: 'Asia/Kolkata',
        status: 'UNPUBLISHED',
      },
    });

    await request(app).get(`/api/v1/events/${draft.id}`).expect(404);
    await request(app).get(`/api/v1/events/${unpublished.id}`).expect(404);
    await request(app).get('/api/v1/events/not-a-uuid').expect(422);
  });

  it('searches across title, venue, city, and category with filters', async () => {
    const organizer = await createTestUser('ORGANIZER');

    await createPublishedEvent(organizer.user.id, {
      title: 'Midnight Frequencies',
      venueName: 'The Humming Tree',
      city: 'Bengaluru',
      category: 'Live Music',
      startsAt: futureDate(3),
    });

    await createPublishedEvent(organizer.user.id, {
      title: 'Laughing Matter',
      venueName: 'Canvas Laugh Club',
      city: 'Mumbai',
      category: 'Comedy',
      startsAt: futureDate(4),
    });

    await createPublishedEvent(organizer.user.id, {
      title: 'Clay and Conversation',
      venueName: 'Paper Boat Studio',
      city: 'Bengaluru',
      category: 'Workshops',
      startsAt: futureDate(5),
    });

    const bySearch = await request(app)
      .get('/api/v1/events')
      .query({ q: 'humming' })
      .expect(200);
    expect(bySearch.body.data.events.map((event: { title: string }) => event.title)).toEqual([
      'Midnight Frequencies',
    ]);

    const byCategory = await request(app)
      .get('/api/v1/events')
      .query({ category: 'Comedy' })
      .expect(200);
    expect(byCategory.body.data.events.map((event: { title: string }) => event.title)).toEqual([
      'Laughing Matter',
    ]);

    const byCityAndTerm = await request(app)
      .get('/api/v1/events')
      .query({ city: 'bengaluru', q: 'clay' })
      .expect(200);
    expect(byCityAndTerm.body.data.events.map((event: { title: string }) => event.title)).toEqual([
      'Clay and Conversation',
    ]);

    const byCityOnly = await request(app)
      .get('/api/v1/events')
      .query({ city: 'bengaluru' })
      .expect(200);
    expect(byCityOnly.body.data.events).toHaveLength(2);
  });

  it('paginates published events with a stable cursor and no duplicates', async () => {
    const organizer = await createTestUser('ORGANIZER');
    const createdIds: string[] = [];

    for (let index = 0; index < 5; index += 1) {
      const event = await createPublishedEvent(organizer.user.id, {
        title: `Paged Room ${index + 1}`,
        startsAt: futureDate(3 + index),
      });
      createdIds.push(event.id);
    }

    const first = await request(app)
      .get('/api/v1/events')
      .query({ limit: 2 })
      .expect(200);
    expect(first.body.data.events).toHaveLength(2);
    expect(first.body.data.nextCursor).toEqual(expect.any(String));

    const second = await request(app)
      .get('/api/v1/events')
      .query({ limit: 2, cursor: first.body.data.nextCursor })
      .expect(200);
    expect(second.body.data.events).toHaveLength(2);

    const third = await request(app)
      .get('/api/v1/events')
      .query({ limit: 2, cursor: second.body.data.nextCursor })
      .expect(200);
    expect(third.body.data.events).toHaveLength(1);
    expect(third.body.data.nextCursor).toBeNull();

    const seen = [
      ...first.body.data.events,
      ...second.body.data.events,
      ...third.body.data.events,
    ].map((event: { id: string }) => event.id);

    expect(seen).toHaveLength(5);
    expect(new Set(seen).size).toBe(5);
    expect(seen).toEqual(createdIds);

    const startsAtValues = [
      ...first.body.data.events,
      ...second.body.data.events,
      ...third.body.data.events,
    ].map((event: { startsAt: string }) => new Date(event.startsAt).getTime());
    expect(startsAtValues).toEqual([...startsAtValues].sort((a, b) => a - b));
  });

  it('filters by date range', async () => {
    const organizer = await createTestUser('ORGANIZER');

    await createPublishedEvent(organizer.user.id, {
      title: 'This Week',
      startsAt: futureDate(4),
    });
    await createPublishedEvent(organizer.user.id, {
      title: 'Next Month',
      startsAt: futureDate(40),
    });

    const response = await request(app)
      .get('/api/v1/events')
      .query({
        from: futureDate(1).toISOString(),
        to: futureDate(10).toISOString(),
      })
      .expect(200);

    expect(response.body.data.events.map((event: { title: string }) => event.title)).toEqual([
      'This Week',
    ]);
  });

  it('rejects invalid filters and malformed cursors', async () => {
    await request(app)
      .get('/api/v1/events')
      .query({ category: 'Not A Category' })
      .expect(422);

    await request(app).get('/api/v1/events').query({ limit: 100 }).expect(422);
    await request(app).get('/api/v1/events').query({ cursor: 'nonsense' }).expect(422);
    await request(app)
      .get('/api/v1/events')
      .query({ from: futureDate(5).toISOString(), to: futureDate(2).toISOString() })
      .expect(422);
  });
});
