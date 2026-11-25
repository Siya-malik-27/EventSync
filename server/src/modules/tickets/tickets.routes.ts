import { Router } from 'express';
import {
  ticketIdParamsSchema,
  ticketVerifyInputSchema,
} from '@eventsync/shared';
import { asyncHandler } from '../../lib/async-handler';
import { authenticate, requireRole } from '../../middleware/auth';
import { validateBody, validateParams } from '../../middleware/validate';
import { getTicket, verifyTicket } from './tickets.controller';

export const ticketRouter = Router();

ticketRouter.use(authenticate);

ticketRouter.post(
  '/verify',
  requireRole('ORGANIZER', 'ADMIN'),
  validateBody(ticketVerifyInputSchema),
  asyncHandler(verifyTicket),
);
ticketRouter.get(
  '/:id',
  validateParams(ticketIdParamsSchema),
  asyncHandler(getTicket),
);
