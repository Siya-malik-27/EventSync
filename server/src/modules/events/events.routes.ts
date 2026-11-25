import { Router } from 'express';
import { eventIdParamsSchema, eventListQuerySchema, seatHoldInputSchema } from '@eventsync/shared';
import { asyncHandler } from '../../lib/async-handler';
import { authenticate, optionalAuthenticate } from '../../middleware/auth';
import { holdRateLimit } from '../../middleware/rate-limit';
import { validateBody, validateParams, validateQuery } from '../../middleware/validate';
import { createHold, getSeatMap } from '../seats/seats.controller';
import { getEvent, listEvents } from './events.controller';

export const eventRouter = Router();

eventRouter.get('/', validateQuery(eventListQuerySchema), asyncHandler(listEvents));
eventRouter.get(
  '/:id/seats',
  optionalAuthenticate,
  validateParams(eventIdParamsSchema),
  asyncHandler(getSeatMap),
);
eventRouter.post(
  '/:id/holds',
  authenticate,
  holdRateLimit,
  validateParams(eventIdParamsSchema),
  validateBody(seatHoldInputSchema),
  asyncHandler(createHold),
);
eventRouter.get('/:id', validateParams(eventIdParamsSchema), asyncHandler(getEvent));
