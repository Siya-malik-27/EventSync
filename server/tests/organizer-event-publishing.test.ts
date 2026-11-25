import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { prisma } from '../src/lib/prisma';
import { resetDatabase } from './helpers/db';
import {
  createTestUser,
  futureIso,
  validEventPayload,
  validSectionPayload,
} from './helpers/events';

async function createCompleteDraft(
  app: ReturnType<typeof createApp>,
  auth: string,
  options: {
    eventOverrides?: Record<string, unknown>;
    sectionOverrides?: Record<string, unknown>;
  } = {},
) {
  const created = await request(app)
    .post('/api/v1/organizer/events')
    .set('Authorization', auth)
    .send(validEventPayload(options.eventOverrides))
    .expect(201);

  const eventId = created.body.data.event.id as string;

  const section = await request(app)
    .post(`/api/v1/organizer/events/${eventId}/sections`)
    .set('Authorization', auth)
    .send(validSectionPayload(options.sectionOverrides))
    .expect(200);

  return { eventId, sectionId: section.body.data.event.sections[0].id as string };
}

describe('organizer publishing, unpublishing, and archiving', () => {
  const app = createApp();

  beforeEach(async () => {
    await resetDatabase();
  });

  it('blocks publishing an incomplete draft with actionable issues', async () => {
    const organizer = await createTestUser('ORGANIZER');

    const created = await request(app)
      .post('/api/v1/organizer/events')
      .set('Authorization', organizer.auth)
      .send(validEventPayload({ description: 'Too short.', imageUrl: '' }))
      .expect(201);

    const eventId = created.body.data.event.id as string;

    const response = await request(app)
      .post(`/api/v1/organizer/events/${eventId}/publish`)
      .set('Authorization', organizer.auth)
      .expect(422);

    expect(response.body.error.code).toBe('VALIDATION_ERROR');
    const issues = response.body.error.details.issues as Array<{ field: string; message: string }>;
    expect(issues.map((issue) => issue.field)).toEqual(
      expect.arrayContaining(['description', 'imageUrl', 'sections']),
    );

    const detail = await request(app)
      .get(`/api/v1/organizer/events/${eventId}`)
      .set('Authorization', organizer.auth)
      .expect(200);
    expect(detail.body.data.event.status).toBe('DRAFT');
  });

  it('publishes a complete draft into discovery and detail', async () => {
    const organizer = await createTestUser('ORGANIZER');
    const { eventId } = await createCompleteDraft(app, organizer.auth);

    const published = await request(app)
      .post(`/api/v1/organizer/events/${eventId}/publish`)
      .set('Authorization', organizer.auth)
      .expect(200);

    expect(published.body.data.event.status).toBe('PUBLISHED');
    expect(published.body.data.event.publishedAt).toEqual(expect.any(String));

    const list = await request(app).get('/api/v1/events').expect(200);
    expect(list.body.data.events.map((event: { id: string }) => event.id)).toContain(eventId);

    const detail = await request(app).get(`/api/v1/events/${eventId}`).expect(200);
    expect(detail.body.data.event).toMatchObject({
      id: eventId,
      title: 'Midnight Frequencies',
      seatCount: 8,
      sectionCount: 1,
    });
  });

  it('unpublishes and republishes without losing the seat layout', async () => {
    const organizer = await createTestUser('ORGANIZER');
    const { eventId } = await createCompleteDraft(app, organizer.auth);

    const published = await request(app)
      .post(`/api/v1/organizer/events/${eventId}/publish`)
      .set('Authorization', organizer.auth)
      .expect(200);

    const firstPublishedAt = published.body.data.event.publishedAt as string;

    const unpublished = await request(app)
      .post(`/api/v1/organizer/events/${eventId}/unpublish`)
      .set('Authorization', organizer.auth)
      .expect(200);
    expect(unpublished.body.data.event.status).toBe('UNPUBLISHED');
    await request(app).get(`/api/v1/events/${eventId}`).expect(404);

    const republished = await request(app)
      .post(`/api/v1/organizer/events/${eventId}/publish`)
      .set('Authorization', organizer.auth)
      .expect(200);

    expect(republished.body.data.event.status).toBe('PUBLISHED');
    expect(republished.body.data.event.publishedAt).toEqual(expect.any(String));
    expect(new Date(republished.body.data.event.publishedAt).getTime()).toBeGreaterThanOrEqual(
      new Date(firstPublishedAt).getTime(),
    );
    expect(republished.body.data.event).toMatchObject({ sectionCount: 1, seatCount: 8 });
    await request(app).get(`/api/v1/events/${eventId}`).expect(200);
  });

  it('archives non-destructively and blocks further changes', async () => {
    const organizer = await createTestUser('ORGANIZER');
    const { eventId } = await createCompleteDraft(app, organizer.auth);

    await request(app)
      .post(`/api/v1/organizer/events/${eventId}/publish`)
      .set('Authorization', organizer.auth)
      .expect(200);

    const archived = await request(app)
      .post(`/api/v1/organizer/events/${eventId}/archive`)
      .set('Authorization', organizer.auth)
      .expect(200);
    expect(archived.body.data.event.status).toBe('ARCHIVED');

    await request(app).get(`/api/v1/events/${eventId}`).expect(404);

    const blockedUpdate = await request(app)
      .patch(`/api/v1/organizer/events/${eventId}`)
      .set('Authorization', organizer.auth)
      .send({ title: 'Back From The Dead' })
      .expect(409);
    expect(blockedUpdate.body.error.code).toBe('EVENT_ARCHIVED');

    const blockedPublish = await request(app)
      .post(`/api/v1/organizer/events/${eventId}/publish`)
      .set('Authorization', organizer.auth)
      .expect(409);
    expect(blockedPublish.body.error.code).toBe('EVENT_ARCHIVED');

    const row = await prisma.event.findUnique({
      where: { id: eventId },
      include: { sections: { include: { _count: { select: { seats: true } } } } },
    });
    expect(row).not.toBeNull();
    expect(row?.status).toBe('ARCHIVED');
    expect(row?.sections[0]?._count.seats).toBe(8);
  });

  it('protects the published public contract during metadata updates', async () => {
    const organizer = await createTestUser('ORGANIZER');
    const { eventId } = await createCompleteDraft(app, organizer.auth, {
      eventOverrides: { maxSeatsPerOrder: 2 },
      sectionOverrides: { rowCount: 1, seatsPerRow: 2 },
    });

    await request(app)
      .post(`/api/v1/organizer/events/${eventId}/publish`)
      .set('Authorization', organizer.auth)
      .expect(200);

    const shortDescription = await request(app)
      .patch(`/api/v1/organizer/events/${eventId}`)
      .set('Authorization', organizer.auth)
      .send({ description: 'Too short for a live room.' })
      .expect(422);
    expect(shortDescription.body.error.message).toContain('40 characters');

    await request(app)
      .patch(`/api/v1/organizer/events/${eventId}`)
      .set('Authorization', organizer.auth)
      .send({ startsAt: futureIso(-1) })
      .expect(422);

    await request(app)
      .patch(`/api/v1/organizer/events/${eventId}`)
      .set('Authorization', organizer.auth)
      .send({ maxSeatsPerOrder: 4 })
      .expect(422);

    const updated = await request(app)
      .patch(`/api/v1/organizer/events/${eventId}`)
      .set('Authorization', organizer.auth)
      .send({ title: 'Midnight Frequencies · Encore' })
      .expect(200);
    expect(updated.body.data.event.title).toBe('Midnight Frequencies · Encore');

    const publicDetail = await request(app).get(`/api/v1/events/${eventId}`).expect(200);
    expect(publicDetail.body.data.event.title).toBe('Midnight Frequencies · Encore');
  });

  it('scopes publish actions to the owning organizer', async () => {
    const owner = await createTestUser('ORGANIZER');
    const other = await createTestUser('ORGANIZER');
    const { eventId } = await createCompleteDraft(app, owner.auth);

    await request(app)
      .post(`/api/v1/organizer/events/${eventId}/publish`)
      .set('Authorization', other.auth)
      .expect(404);

    await request(app)
      .post(`/api/v1/organizer/events/${eventId}/unpublish`)
      .set('Authorization', other.auth)
      .expect(404);

    await request(app)
      .post(`/api/v1/organizer/events/${eventId}/archive`)
      .set('Authorization', other.auth)
      .expect(404);

    const row = await prisma.event.findUnique({ where: { id: eventId } });
    expect(row?.status).toBe('DRAFT');
  });
});
