import { Router } from 'express';
import { bookingIdParamsSchema, createBookingInputSchema } from '@eventsync/shared';
import { asyncHandler } from '../../lib/async-handler';
import { authenticate } from '../../middleware/auth';
import { validateBody, validateParams } from '../../middleware/validate';
import { createBooking, getMyBooking, listBookings } from './bookings.controller';

export const bookingRouter = Router();

bookingRouter.use(authenticate);

bookingRouter.post('/', validateBody(createBookingInputSchema), asyncHandler(createBooking));
bookingRouter.get('/me', asyncHandler(listBookings));
bookingRouter.get(
  '/:id',
  validateParams(bookingIdParamsSchema),
  asyncHandler(getMyBooking),
);
