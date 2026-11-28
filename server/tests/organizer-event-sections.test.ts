import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { prisma } from '../src/lib/prisma';
import { resetDatabase } from './helpers/db';
import { createTestUser, validEventPayload, validSectionPayload } from './helpers/events';

async function createDraft(
  app: ReturnType<typeof createApp>,
  auth: string,
  overrides: Record<string, unknown> = {},
) {
  const response = await request(app)
    .post('/api/v1/organizer/events')
    .set('Authorization', auth)
    .send(validEventPayload(overrides))
    .expect(201);

  return response.body.data.event.id as string;
}

describe('organizer seat sections, layout, and pricing', () => {
  const app = createApp();

  beforeEach(async () => {
    await resetDatabase();
  });

  it('adds a section and generates row-labelled seats with the section price', async () => {
    const organizer = await createTestUser('ORGANIZER');
    const eventId = await createDraft(app, organizer.auth);

    const response = await request(app)
      .post(`/api/v1/organizer/events/${eventId}/sections`)
      .set('Authorization', organizer.auth)
      .send(
        validSectionPayload({ name: 'Stalls', priceMinor: 175_000, rowCount: 27, seatsPerRow: 2 }),
      )
      .expect(200);

    const event = response.body.data.event;
    expect(event.sectionCount).toBe(1);
    expect(event.seatCount).toBe(54);
    expect(event.sections[0]).toMatchObject({
      name: 'Stalls',
      priceMinor: 175_000,
      currency: 'INR',
      rowCount: 27,
      seatsPerRow: 2,
      seatCount: 54,
    });

    const seats = await prisma.seat.findMany({
      where: { eventId },
      orderBy: [{ rowLabel: 'asc' }, { seatNumber: 'asc' }],
    });

    expect(seats).toHaveLength(54);
    expect(seats[0]).toMatchObject({
      rowLabel: 'A',
      seatNumber: 1,
      priceMinor: 175_000,
      currency: 'INR',
    });
    expect(seats.some((seat) => seat.rowLabel === 'Z')).toBe(true);
    expect(seats.some((seat) => seat.rowLabel === 'AA')).toBe(true);
  });

  it('updates a section layout, price, and regenerated seats', async () => {
    const organizer = await createTestUser('ORGANIZER');
    const eventId = await createDraft(app, organizer.auth);

    const created = await request(app)
      .post(`/api/v1/organizer/events/${eventId}/sections`)
      .set('Authorization', organizer.auth)
      .send(validSectionPayload({ name: 'Floor', rowCount: 2, seatsPerRow: 4 }))
      .expect(200);

    const sectionId = created.body.data.event.sections[0].id as string;

    const updated = await request(app)
      .patch(`/api/v1/organizer/events/${eventId}/sections/${sectionId}`)
      .set('Authorization', organizer.auth)
      .send(
        validSectionPayload({
          name: 'Floor Plus',
          priceMinor: 210_000,
          rowCount: 3,
          seatsPerRow: 3,
          sortOrder: 2,
        }),
      )
      .expect(200);

    expect(updated.body.data.event.sections[0]).toMatchObject({
      id: sectionId,
      name: 'Floor Plus',
      priceMinor: 210_000,
      rowCount: 3,
      seatsPerRow: 3,
      seatCount: 9,
      sortOrder: 2,
    });

    const seats = await prisma.seat.findMany({ where: { sectionId } });
    expect(seats).toHaveLength(9);
    expect(new Set(seats.map((seat) => seat.rowLabel))).toEqual(new Set(['A', 'B', 'C']));
    expect(seats.every((seat) => seat.priceMinor === 210_000)).toBe(true);
  });

  it('deletes a section and its seats without touching the event', async () => {
    const organizer = await createTestUser('ORGANIZER');
    const eventId = await createDraft(app, organizer.auth);

    const created = await request(app)
      .post(`/api/v1/organizer/events/${eventId}/sections`)
      .set('Authorization', organizer.auth)
      .send(validSectionPayload({ name: 'Balcony' }))
      .expect(200);

    const sectionId = created.body.data.event.sections[0].id as string;

    const deleted = await request(app)
      .delete(`/api/v1/organizer/events/${eventId}/sections/${sectionId}`)
      .set('Authorization', organizer.auth)
      .expect(200);

    expect(deleted.body.data.event).toMatchObject({ sectionCount: 0, seatCount: 0 });
    expect(await prisma.seat.count({ where: { sectionId } })).toBe(0);
    expect(await prisma.event.findUnique({ where: { id: eventId } })).not.toBeNull();
  });

  it('rejects duplicate names and seat counts above 1,000', async () => {
    const organizer = await createTestUser('ORGANIZER');
    const eventId = await createDraft(app, organizer.auth);

    await request(app)
      .post(`/api/v1/organizer/events/${eventId}/sections`)
      .set('Authorization', organizer.auth)
      .send(validSectionPayload({ name: 'Floor' }))
      .expect(200);

    const duplicate = await request(app)
      .post(`/api/v1/organizer/events/${eventId}/sections`)
      .set('Authorization', organizer.auth)
      .send(validSectionPayload({ name: 'Floor' }))
      .expect(409);
    expect(duplicate.body.error.code).toBe('SECTION_NAME_TAKEN');

    const tooLarge = await request(app)
      .post(`/api/v1/organizer/events/${eventId}/sections`)
      .set('Authorization', organizer.auth)
      .send(validSectionPayload({ name: 'Huge', rowCount: 50, seatsPerRow: 50 }))
      .expect(422);
    expect(tooLarge.body.error.code).toBe('VALIDATION_ERROR');

    const room = await request(app)
      .post(`/api/v1/organizer/events/${eventId}/sections`)
      .set('Authorization', organizer.auth)
      .send(validSectionPayload({ name: 'Room', rowCount: 20, seatsPerRow: 20 }))
      .expect(200);

    const roomId = room.body.data.event.sections.find(
      (section: { name: string }) => section.name === 'Room',
    ).id as string;

    const overLimit = await request(app)
      .patch(`/api/v1/organizer/events/${eventId}/sections/${roomId}`)
      .set('Authorization', organizer.auth)
      .send(validSectionPayload({ name: 'Room', rowCount: 50, seatsPerRow: 21 }))
      .expect(422);
    expect(overLimit.body.error.message).toContain('1,000');
  });

  it('freezes layout and pricing once the event is published', async () => {
    const organizer = await createTestUser('ORGANIZER');
    const eventId = await createDraft(app, organizer.auth);

    const created = await request(app)
      .post(`/api/v1/organizer/events/${eventId}/sections`)
      .set('Authorization', organizer.auth)
      .send(validSectionPayload({ name: 'Floor', rowCount: 2, seatsPerRow: 4 }))
      .expect(200);

    const sectionId = created.body.data.event.sections[0].id as string;

    await request(app)
      .post(`/api/v1/organizer/events/${eventId}/publish`)
      .set('Authorization', organizer.auth)
      .expect(200);

    const addLocked = await request(app)
      .post(`/api/v1/organizer/events/${eventId}/sections`)
      .set('Authorization', organizer.auth)
      .send(validSectionPayload({ name: 'Late Addition' }))
      .expect(409);
    expect(addLocked.body.error.code).toBe('EVENT_LAYOUT_LOCKED');

    const updateLocked = await request(app)
      .patch(`/api/v1/organizer/events/${eventId}/sections/${sectionId}`)
      .set('Authorization', organizer.auth)
      .send(
        validSectionPayload({ name: 'Floor', priceMinor: 999_000, rowCount: 2, seatsPerRow: 4 }),
      )
      .expect(409);
    expect(updateLocked.body.error.code).toBe('EVENT_LAYOUT_LOCKED');

    await request(app)
      .delete(`/api/v1/organizer/events/${eventId}/sections/${sectionId}`)
      .set('Authorization', organizer.auth)
      .expect(409);
  });

  it('keeps section operations scoped to the owning organizer', async () => {
    const owner = await createTestUser('ORGANIZER');
    const other = await createTestUser('ORGANIZER');
    const eventId = await createDraft(app, owner.auth);

    const created = await request(app)
      .post(`/api/v1/organizer/events/${eventId}/sections`)
      .set('Authorization', owner.auth)
      .send(validSectionPayload({ name: 'Floor' }))
      .expect(200);

    const sectionId = created.body.data.event.sections[0].id as string;

    await request(app)
      .post(`/api/v1/organizer/events/${eventId}/sections`)
      .set('Authorization', other.auth)
      .send(validSectionPayload({ name: 'Intruder' }))
      .expect(404);

    await request(app)
      .patch(`/api/v1/organizer/events/${eventId}/sections/${sectionId}`)
      .set('Authorization', other.auth)
      .send(validSectionPayload({ name: 'Intruder' }))
      .expect(404);

    await request(app)
      .delete(`/api/v1/organizer/events/${eventId}/sections/${sectionId}`)
      .set('Authorization', other.auth)
      .expect(404);

    expect(await prisma.seatSection.count({ where: { eventId } })).toBe(1);
  });
});
