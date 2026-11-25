import { createServer, type Server as HttpServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { SeatRealtimePayload } from '@eventsync/shared';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { io as createClient, type Socket } from 'socket.io-client';
import { createApp } from '../src/app';
import { prisma } from '../src/lib/prisma';
import { redis } from '../src/lib/redis';
import { sweepExpiredHolds } from '../src/modules/seats/seat-hold.service';
import { HOLD_EXPIRY_ZSET } from '../src/modules/seats/seat.constants';
import { closeSocket, initSocket } from '../src/realtime/socket';
import { resetDatabase } from './helpers/db';
import { createPublishedEvent, createTestUser } from './helpers/events';

const clients: Socket[] = [];
let httpServer: HttpServer | null = null;
let baseUrl = '';

function once<T>(socket: Socket, event: string, timeoutMs = 3_000): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.off(event, handler);
      reject(new Error(`Timed out waiting for ${event}`));
    }, timeoutMs);

    function handler(payload: T) {
      clearTimeout(timer);
      resolve(payload);
    }

    socket.once(event, handler);
  });
}

async function connectClient(): Promise<Socket> {
  const client = createClient(baseUrl, {
    transports: ['websocket'],
    forceNew: true,
    reconnection: false,
    timeout: 5_000,
  });

  clients.push(client);

  return new Promise((resolve, reject) => {
    client.once('connect', () => resolve(client));
    client.once('connect_error', reject);
  });
}

async function joinEvent(client: Socket, eventId: string): Promise<{ eventId: string }> {
  const refreshed = once<{ eventId: string }>(client, 'availability:refresh');
  client.emit('event:join', { eventId });
  return refreshed;
}

async function seatsFor(eventId: string) {
  return prisma.seat.findMany({
    where: { eventId },
    orderBy: [{ rowLabel: 'asc' }, { seatNumber: 'asc' }],
  });
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

describe('seat realtime updates', () => {
  beforeEach(async () => {
    await resetDatabase();

    const app = createApp();
    httpServer = createServer(app);
    initSocket(httpServer);

    await new Promise<void>((resolve) => {
      httpServer!.listen(0, '127.0.0.1', resolve);
    });

    baseUrl = `http://127.0.0.1:${(httpServer.address() as AddressInfo).port}`;
  });

  afterEach(async () => {
    for (const client of clients.splice(0)) {
      client.disconnect();
    }

    await closeSocket();
    httpServer = null;
  });

  it('broadcasts holds and owner releases only inside the event room', async () => {
    const organizer = await createTestUser('ORGANIZER');
    const owner = await createTestUser('CUSTOMER');
    const event = await createPublishedEvent(organizer.user.id);
    const otherEvent = await createPublishedEvent(organizer.user.id);
    const seat = (await seatsFor(event.id))[0];

    const inside = await connectClient();
    const outside = await connectClient();
    const outsideEvents: string[] = [];
    outside.on('seats:held', () => outsideEvents.push('held'));
    outside.on('seats:released', () => outsideEvents.push('released'));

    await joinEvent(inside, event.id);
    await joinEvent(outside, otherEvent.id);

    const heldUpdate = once<SeatRealtimePayload>(inside, 'seats:held');
    const created = await request(baseUrl)
      .post(`/api/v1/events/${event.id}/holds`)
      .set('Authorization', owner.auth)
      .send({ seatIds: [seat.id] })
      .expect(201);

    const hold = created.body.data.hold;
    const held = await heldUpdate;

    expect(held).toMatchObject({
      eventId: event.id,
      seatIds: [seat.id],
      version: expect.any(Number),
    });
    expect(new Date(held.expiresAt!).getTime()).toBe(new Date(hold.expiresAt).getTime());
    expect(held).not.toHaveProperty('userId');
    expect(JSON.stringify(held)).not.toContain(owner.user.id);

    const releasedUpdate = once<SeatRealtimePayload>(inside, 'seats:released');
    await request(baseUrl)
      .delete(`/api/v1/holds/${hold.id}`)
      .set('Authorization', owner.auth)
      .expect(200);

    const released = await releasedUpdate;
    expect(released).toMatchObject({
      eventId: event.id,
      seatIds: [seat.id],
      reason: 'released',
      version: expect.any(Number),
    });

    await wait(150);
    expect(outsideEvents).toEqual([]);
  });

  it('broadcasts expiry sweeps with the expired reason', async () => {
    const organizer = await createTestUser('ORGANIZER');
    const owner = await createTestUser('CUSTOMER');
    const event = await createPublishedEvent(organizer.user.id);
    const seat = (await seatsFor(event.id))[0];

    const client = await connectClient();
    await joinEvent(client, event.id);

    const created = await request(baseUrl)
      .post(`/api/v1/events/${event.id}/holds`)
      .set('Authorization', owner.auth)
      .send({ seatIds: [seat.id] })
      .expect(201);
    const holdId = created.body.data.hold.id as string;

    const expiredUpdate = once<SeatRealtimePayload>(client, 'seats:released');
    await redis.zadd(HOLD_EXPIRY_ZSET, Date.now() - 1_000, holdId);

    expect(await sweepExpiredHolds()).toBe(1);

    const expired = await expiredUpdate;
    expect(expired).toMatchObject({
      eventId: event.id,
      seatIds: [seat.id],
      reason: 'expired',
      version: expect.any(Number),
    });

    await request(baseUrl)
      .get(`/api/v1/holds/${holdId}`)
      .set('Authorization', owner.auth)
      .expect(404);
  });

  it('re-emits the availability snapshot signal when a client joins again', async () => {
    const organizer = await createTestUser('ORGANIZER');
    const owner = await createTestUser('CUSTOMER');
    const event = await createPublishedEvent(organizer.user.id);
    const seat = (await seatsFor(event.id))[0];

    const firstConnection = await connectClient();
    expect(await joinEvent(firstConnection, event.id)).toEqual({ eventId: event.id });
    firstConnection.disconnect();

    const reconnected = await connectClient();
    expect(await joinEvent(reconnected, event.id)).toEqual({ eventId: event.id });

    const heldUpdate = once<SeatRealtimePayload>(reconnected, 'seats:held');
    await request(baseUrl)
      .post(`/api/v1/events/${event.id}/holds`)
      .set('Authorization', owner.auth)
      .send({ seatIds: [seat.id] })
      .expect(201);

    expect((await heldUpdate).seatIds).toEqual([seat.id]);
  });
});
