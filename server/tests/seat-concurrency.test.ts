import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { prisma } from '../src/lib/prisma';
import { redis } from '../src/lib/redis';
import { seatKey } from '../src/modules/seats/seat.constants';
import { resetDatabase } from './helpers/db';
import { createPublishedEvent, createTestUser } from './helpers/events';

async function seatsFor(eventId: string) {
  return prisma.seat.findMany({
    where: { eventId },
    orderBy: [{ rowLabel: 'asc' }, { seatNumber: 'asc' }],
  });
}

describe('concurrent seat holds', () => {
  const app = createApp();

  beforeEach(async () => {
    await resetDatabase();
  });

  it('grants exactly one of 50 simultaneous attempts on the same seat', async () => {
    const organizer = await createTestUser('ORGANIZER');
    const event = await createPublishedEvent(organizer.user.id);
    const seat = (await seatsFor(event.id))[0];

    const competitors = await Promise.all(
      Array.from({ length: 50 }, () => createTestUser('CUSTOMER')),
    );

    const responses = await Promise.all(
      competitors.map((competitor) =>
        request(app)
          .post(`/api/v1/events/${event.id}/holds`)
          .set('Authorization', competitor.auth)
          .send({ seatIds: [seat.id] }),
      ),
    );

    const winners = responses.filter((response) => response.status === 201);
    const losers = responses.filter((response) => response.status === 409);

    expect(winners).toHaveLength(1);
    expect(losers).toHaveLength(49);
    expect(responses.every((response) => [201, 409].includes(response.status))).toBe(true);

    for (const loser of losers) {
      expect(loser.body.error.code).toBe('SEATS_UNAVAILABLE');
      expect(loser.body.error.details.seatIds).toEqual([seat.id]);
    }

    const winnerIndex = responses.findIndex((response) => response.status === 201);
    const winningHold = winners[0].body.data.hold;
    expect(winningHold.seatIds).toEqual([seat.id]);
    expect(await redis.get(seatKey(event.id, seat.id))).toBe(winningHold.id);

    const map = await request(app).get(`/api/v1/events/${event.id}/seats`).expect(200);
    const lockedSeat = map.body.data.seatMap.sections[0].rows
      .flatMap((row: { seats: Array<{ id: string; status: string }> }) => row.seats)
      .find((item: { id: string }) => item.id === seat.id);

    expect(lockedSeat.status).toBe('HELD');

    const ownerLookup = await request(app)
      .get(`/api/v1/holds/${winningHold.id}`)
      .set('Authorization', competitors[winnerIndex].auth)
      .expect(200);
    expect(ownerLookup.body.data.hold.id).toBe(winningHold.id);
  });

  it('keeps disputed multi-seat holds all-or-nothing', async () => {
    const organizer = await createTestUser('ORGANIZER');
    const event = await createPublishedEvent(organizer.user.id);
    const seats = await seatsFor(event.id);
    const requested = [seats[0].id, seats[1].id];

    const competitors = await Promise.all(
      Array.from({ length: 25 }, () => createTestUser('CUSTOMER')),
    );

    const responses = await Promise.all(
      competitors.map((competitor) =>
        request(app)
          .post(`/api/v1/events/${event.id}/holds`)
          .set('Authorization', competitor.auth)
          .send({ seatIds: requested }),
      ),
    );

    const winners = responses.filter((response) => response.status === 201);
    const losers = responses.filter((response) => response.status === 409);

    expect(winners).toHaveLength(1);
    expect(losers).toHaveLength(24);

    const winningHold = winners[0].body.data.hold;
    expect(winningHold.seatIds).toEqual(requested);

    for (const seatId of requested) {
      expect(await redis.get(seatKey(event.id, seatId))).toBe(winningHold.id);
    }

    const holdKeys = await redis.keys('hold:*');
    const ownerHolds = holdKeys.filter((key) => /^hold:[0-9a-f-]{36}$/.test(key));
    expect(ownerHolds).toEqual([`hold:${winningHold.id}`]);
  });
});
