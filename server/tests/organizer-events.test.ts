import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { resetDatabase } from './helpers/db';
import {
  createTestUser,
  futureIso,
  validEventPayload,
} from './helpers/events';

describe('organizer event creation and ownership', () => {
  const app = createApp();

  beforeEach(async () => {
    await resetDatabase();
  });

  it('creates a draft event for an organizer and keeps it out of public discovery', async () => {
    const organizer = await createTestUser('ORGANIZER');

    const created = await request(app)
      .post('/api/v1/organizer/events')
      .set('Authorization', organizer.auth)
      .send(validEventPayload())
      .expect(201);

    expect(created.body.data.event).toMatchObject({
      title: 'Midnight Frequencies',
      status: 'DRAFT',
      category: 'Live Music',
      city: 'Bengaluru',
      sectionCount: 0,
      seatCount: 0,
    });
    expect(created.body.data.event.id).toEqual(expect.any(String));

    const publicList = await request(app).get('/api/v1/events').expect(200);
    expect(publicList.body.data.events).toEqual([]);
  });

  it('requires authentication and the organizer role', async () => {
    const customer = await createTestUser('CUSTOMER');

    await request(app)
      .post('/api/v1/organizer/events')
      .send(validEventPayload())
      .expect(401);

    const forbidden = await request(app)
      .post('/api/v1/organizer/events')
      .set('Authorization', customer.auth)
      .send(validEventPayload())
      .expect(403);

    expect(forbidden.body.error.code).toBe('FORBIDDEN');
  });

  it('validates event input and rejects an end time before the start time', async () => {
    const organizer = await createTestUser('ORGANIZER');

    const invalidTitle = await request(app)
      .post('/api/v1/organizer/events')
      .set('Authorization', organizer.auth)
      .send(validEventPayload({ title: 'x' }))
      .expect(422);

    expect(invalidTitle.body.error.code).toBe('VALIDATION_ERROR');

    const invalidDates = await request(app)
      .post('/api/v1/organizer/events')
      .set('Authorization', organizer.auth)
      .send(
        validEventPayload({
          startsAt: futureIso(7),
          endsAt: futureIso(6),
        }),
      )
      .expect(422);

    expect(invalidDates.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('updates draft metadata and hides another organizer’s event behind a 404', async () => {
    const owner = await createTestUser('ORGANIZER');
    const other = await createTestUser('ORGANIZER');

    const created = await request(app)
      .post('/api/v1/organizer/events')
      .set('Authorization', owner.auth)
      .send(validEventPayload())
      .expect(201);

    const eventId = created.body.data.event.id as string;

    const updated = await request(app)
      .patch(`/api/v1/organizer/events/${eventId}`)
      .set('Authorization', owner.auth)
      .send({ title: 'Midnight Frequencies — Second Room', city: 'Mumbai' })
      .expect(200);

    expect(updated.body.data.event).toMatchObject({
      title: 'Midnight Frequencies — Second Room',
      city: 'Mumbai',
      description:
        'A late-night live set built around warm synths, patient grooves, and a room that knows how to listen.',
      timezone: 'Asia/Kolkata',
      maxSeatsPerOrder: 4,
    });

    await request(app)
      .get(`/api/v1/organizer/events/${eventId}`)
      .set('Authorization', other.auth)
      .expect(404);

    await request(app)
      .patch(`/api/v1/organizer/events/${eventId}`)
      .set('Authorization', other.auth)
      .send({ title: 'Taken Over' })
      .expect(404);
  });

  it('lists only the signed-in organizer’s events', async () => {
    const owner = await createTestUser('ORGANIZER');
    const other = await createTestUser('ORGANIZER');

    await request(app)
      .post('/api/v1/organizer/events')
      .set('Authorization', owner.auth)
      .send(validEventPayload({ title: 'Owner Event One' }))
      .expect(201);

    await request(app)
      .post('/api/v1/organizer/events')
      .set('Authorization', owner.auth)
      .send(validEventPayload({ title: 'Owner Event Two' }))
      .expect(201);

    await request(app)
      .post('/api/v1/organizer/events')
      .set('Authorization', other.auth)
      .send(validEventPayload({ title: 'Other Organizer Event' }))
      .expect(201);

    const list = await request(app)
      .get('/api/v1/organizer/events')
      .set('Authorization', owner.auth)
      .expect(200);

    expect(list.body.data.events).toHaveLength(2);
    expect(list.body.data.events.map((event: { title: string }) => event.title)).toEqual(
      expect.arrayContaining(['Owner Event One', 'Owner Event Two']),
    );
  });
});
