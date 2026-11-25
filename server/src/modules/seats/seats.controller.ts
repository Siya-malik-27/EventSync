import type { RequestHandler } from 'express';
import type { SeatHoldInput } from '@eventsync/shared';
import {
  createSeatHold,
  getSeatHold,
  releaseSeatHold,
} from './seat-hold.service';
import { getEventSeatMap } from './seat-map.service';

export const getSeatMap: RequestHandler = async (req, res) => {
  const { id } = req.validatedParams as { id: string };
  const seatMap = await getEventSeatMap(id, req.user?.id);

  res.status(200).json({ data: { seatMap } });
};

export const createHold: RequestHandler = async (req, res) => {
  const { id } = req.validatedParams as { id: string };
  const { seatIds } = req.validatedBody as SeatHoldInput;
  const hold = await createSeatHold(req.user!.id, id, seatIds);

  res.status(201).json({ data: { hold } });
};

export const getHold: RequestHandler = async (req, res) => {
  const { id } = req.validatedParams as { id: string };
  const hold = await getSeatHold(req.user!.id, id);

  res.status(200).json({ data: { hold } });
};

export const releaseHold: RequestHandler = async (req, res) => {
  const { id } = req.validatedParams as { id: string };
  const release = await releaseSeatHold(req.user!.id, id);

  if (!release) {
    res.status(204).end();
    return;
  }

  res.status(200).json({ data: { release } });
};
