import type { Server as HttpServer } from 'node:http';
import { joinEventRoomSchema, type SeatRealtimePayload } from '@eventsync/shared';
import { Server } from 'socket.io';
import { clientOrigins } from '../config/env';
import { logger } from '../lib/logger';

let io: Server | null = null;

export const eventRoom = (eventId: string) => `event:${eventId}`;

export function initSocket(httpServer: HttpServer): Server {
  io = new Server(httpServer, {
    cors: {
      origin: clientOrigins,
      credentials: true,
    },
    connectionStateRecovery: {
      maxDisconnectionDuration: 2 * 60 * 1000,
      skipMiddlewares: true,
    },
  });

  io.on('connection', (socket) => {
    socket.on('event:join', async (payload: unknown) => {
      const parsed = joinEventRoomSchema.safeParse(payload);
      if (!parsed.success) return;

      await socket.join(eventRoom(parsed.data.eventId));
      socket.emit('availability:refresh', { eventId: parsed.data.eventId });
    });

    socket.on('event:leave', (payload: unknown) => {
      const parsed = joinEventRoomSchema.safeParse(payload);
      if (!parsed.success) return;

      void socket.leave(eventRoom(parsed.data.eventId));
    });
  });

  logger.info('Socket.IO listening for seat availability');
  return io;
}

/**
 * Availability payloads contain seat IDs and expiry only. User identity never
 * leaves the backend through the socket layer.
 */
export function emitSeatUpdate(
  type: 'seats:held' | 'seats:released' | 'seats:booked',
  payload: SeatRealtimePayload,
): void {
  io?.to(eventRoom(payload.eventId)).emit(type, payload);
}

export function closeSocket(): Promise<void> {
  return new Promise((resolve) => {
    if (!io) {
      resolve();
      return;
    }

    io.close(() => {
      io = null;
      resolve();
    });
  });
}
