import type { RequestHandler } from 'express';
import type { CreateBookingInput } from '@eventsync/shared';
import {
  createBookingCheckout,
  getBookingDetail,
  listMyBookings,
} from './booking.service';

export const createBooking: RequestHandler = async (req, res) => {
  const { holdId, idempotencyKey } = req.validatedBody as CreateBookingInput;
  const result = await createBookingCheckout(req.user!.id, holdId, idempotencyKey);

  res.status(result.created ? 201 : 200).json({ data: result.response });
};

export const getMyBooking: RequestHandler = async (req, res) => {
  const { id } = req.validatedParams as { id: string };
  const response = await getBookingDetail(req.user!.id, id);

  res.status(200).json({ data: response });
};

export const listBookings: RequestHandler = async (req, res) => {
  const response = await listMyBookings(req.user!.id);

  res.status(200).json({ data: response });
};
